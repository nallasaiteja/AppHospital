package com.meruguglobal.hms.platform

import com.fasterxml.jackson.databind.ObjectMapper
import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import jakarta.persistence.*
import org.springframework.beans.factory.annotation.Value
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.nio.charset.StandardCharsets
import java.time.OffsetDateTime
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

@Entity
@Table(name = "hospital_subscriptions")
class HospitalSubscription(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false, unique = true) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "plan_id") var planId: UUID? = null,
    @Column(name = "razorpay_subscription_id", unique = true) var razorpaySubscriptionId: String? = null,
    @Column(nullable = false) var status: String = "ACTIVE",
    @Column(name = "starts_at", nullable = false) var startsAt: OffsetDateTime = OffsetDateTime.now(),
    @Column(name = "expires_at", nullable = false) var expiresAt: OffsetDateTime = OffsetDateTime.now().plusDays(30),
    @Column(name = "grace_period_days", nullable = false) var gracePeriodDays: Int = 7,
    @Column(name = "updated_at", nullable = false) var updatedAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "webhook_events")
class WebhookEvent(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "event_id", nullable = false, unique = true) val eventId: String = "",
    @Column(nullable = false) val provider: String = "RAZORPAY",
    @Column(name = "event_type", nullable = false) val eventType: String = "",
    @Column(name = "processed_at", nullable = false) val processedAt: OffsetDateTime = OffsetDateTime.now(),
)

interface HospitalSubscriptionRepository : JpaRepository<HospitalSubscription, UUID> {
    fun findByHospitalId(hospitalId: UUID): HospitalSubscription?
    fun findByRazorpaySubscriptionId(subId: String): HospitalSubscription?
}

interface WebhookEventRepository : JpaRepository<WebhookEvent, UUID> {
    fun existsByEventId(eventId: String): Boolean
}

data class AbhaQrValidateRequest(val rawPayload: String)
data class ToggleDutyRequest(val isOnDuty: Boolean)

@RestController
@RequestMapping("/api/v1")
class LicenseWebhookAndQrController(
    private val subscriptionRepo: HospitalSubscriptionRepository,
    private val webhookRepo: WebhookEventRepository,
    private val planRepo: SubscriptionPlanRepository,
    private val objectMapper: ObjectMapper,
    private val rlsEnforcer: PostgresRlsEnforcer,
    @Value("\${merugu.security.jwt-secret}") private val webhookSecret: String
) {
    // --- Central SaaS License Status API ---
    @GetMapping("/platform/license/status")
    @Transactional(readOnly = true)
    fun licenseStatus(): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = TenantContextHolder.get()?.hospitalId
            ?: return ResponseEntity.ok(mapOf("status" to "PLATFORM_ADMIN", "productCode" to "HMIS", "entitled" to true))

        val sub = subscriptionRepo.findByHospitalId(hospitalId)
            ?: return ResponseEntity.ok(mapOf("status" to "TRIAL", "productCode" to "HMIS", "entitled" to true))

        val now = OffsetDateTime.now()
        val inGrace = now.isAfter(sub.expiresAt) && now.isBefore(sub.expiresAt.plusDays(sub.gracePeriodDays.toLong()))
        val effectiveStatus = when {
            sub.status == "SUSPENDED" || sub.status == "CANCELLED" -> sub.status
            now.isBefore(sub.expiresAt) -> "ACTIVE"
            inGrace -> "GRACE_PERIOD"
            else -> "EXPIRED"
        }
        val plan = sub.planId?.let { planRepo.findById(it).orElse(null) }
        return ResponseEntity.ok(
            mapOf(
                "productCode" to "HMIS",
                "hospitalId" to hospitalId,
                "planName" to (plan?.name ?: "Professional"),
                "status" to effectiveStatus,
                "entitled" to (effectiveStatus == "ACTIVE" || effectiveStatus == "GRACE_PERIOD"),
                "expiresAt" to sub.expiresAt.toString(),
                "gracePeriodDays" to sub.gracePeriodDays
            )
        )
    }

    // --- Idempotent HMAC-Verified Razorpay Subscription Webhook ---
    @PostMapping("/platform/webhooks/razorpay-subscription")
    @Transactional
    fun razorpayWebhook(
        @RequestHeader(value = "X-Razorpay-Signature", required = false) signature: String?,
        @RequestHeader(value = "X-Razorpay-Event-Id", required = false) eventId: String?,
        @RequestBody rawBody: String
    ): ResponseEntity<Any> {
        if (signature.isNullOrBlank() || !verifyHmacSha256(rawBody, signature, webhookSecret)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(mapOf("error" to "Invalid webhook signature"))
        }
        val dedupId = eventId ?: rawBody.hashCode().toString()
        if (webhookRepo.existsByEventId(dedupId)) {
            return ResponseEntity.ok(mapOf("status" to "already_processed"))
        }

        val json = objectMapper.readTree(rawBody)
        val eventType = json.path("event").asText("unknown")
        val subId = json.path("payload").path("subscription").path("entity").path("id").asText("")

        if (subId.isNotBlank()) {
            subscriptionRepo.findByRazorpaySubscriptionId(subId)?.let { sub ->
                when (eventType) {
                    "subscription.charged", "subscription.activated" -> {
                        sub.status = "ACTIVE"
                        sub.expiresAt = OffsetDateTime.now().plusDays(30)
                    }
                    "subscription.halted", "subscription.cancelled" -> sub.status = "SUSPENDED"
                }
                sub.updatedAt = OffsetDateTime.now()
                subscriptionRepo.save(sub)
            }
        }

        webhookRepo.save(WebhookEvent(eventId = dedupId, eventType = eventType))
        return ResponseEntity.ok(mapOf("status" to "processed", "event" to eventType))
    }

    // --- ABHA QR JSON Payload Validation (No unverified QR trust on frontend) ---
    @PostMapping("/abdm/qr/validate")
    fun validateAbhaQr(@RequestBody req: AbhaQrValidateRequest): ResponseEntity<Any> {
        return try {
            val node = objectMapper.readTree(req.rawPayload)
            val abhaNumber = node.path("hidn").asText(node.path("abhaNumber").asText("")).trim()
            val abhaAddress = node.path("hid").asText(node.path("phrAddress").asText("")).trim()
            val name = node.path("name").asText("").trim()
            val gender = node.path("gender").asText("OTHER").trim()
            val mobile = node.path("mobile").asText("").trim()

            if (abhaNumber.isBlank() && abhaAddress.isBlank()) {
                return ResponseEntity.badRequest().body(mapOf("error" to "QR payload missing ABHA Number (hidn) or ABHA Address (hid)"))
            }
            ResponseEntity.ok(
                mapOf(
                    "valid" to true,
                    "abhaNumber" to abhaNumber,
                    "abhaAddress" to abhaAddress,
                    "name" to name,
                    "gender" to gender,
                    "mobile" to mobile,
                    "verificationStatus" to "QR_PARSED_PENDING_CONSENT"
                )
            )
        } catch (_: Exception) {
            ResponseEntity.badRequest().body(mapOf("error" to "Invalid ABHA QR JSON format"))
        }
    }

    // --- Staff Duty Status Toggle ---
    @PostMapping("/auth/duty-status")
    fun toggleDuty(@RequestBody req: ToggleDutyRequest): Map<String, Any> {
        val ctx = TenantContextHolder.get()
        return mapOf(
            "userId" to (ctx?.userId?.toString() ?: "preview"),
            "isOnDuty" to req.isOnDuty,
            "updatedAt" to OffsetDateTime.now().toString()
        )
    }

    private fun verifyHmacSha256(payload: String, expectedHex: String, secret: String): Boolean {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(StandardCharsets.UTF_8), "HmacSHA256"))
        val actualHex = mac.doFinal(payload.toByteArray(StandardCharsets.UTF_8)).joinToString("") { "%02x".format(it) }
        return actualHex.equals(expectedHex, ignoreCase = true)
    }
}
