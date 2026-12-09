package com.meruguglobal.hms.finance

import com.meruguglobal.hms.clinical.AppointmentRepository
import com.meruguglobal.hms.clinical.DepartmentRepository
import com.meruguglobal.hms.clinical.PatientRepository
import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import com.meruguglobal.hms.platform.PlatformUserRepository
import jakarta.persistence.*
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.Year
import java.util.UUID

@Entity
@Table(name = "invoices")
class Invoice(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "invoice_number", nullable = false) val invoiceNumber: String = "",
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "appointment_id") val appointmentId: UUID? = null,
    @Column(name = "doctor_id") val doctorId: UUID? = null,
    @Column(name = "invoice_type", nullable = false) val invoiceType: String = "OPD_CONSULTATION",
    @Column(name = "total_amount", nullable = false) val totalAmount: BigDecimal = BigDecimal.ZERO,
    @Column(name = "paid_amount", nullable = false) var paidAmount: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) var status: String = "UNPAID",
    @Column(name = "issued_at", nullable = false) val issuedAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "payments")
class Payment(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "invoice_id", nullable = false) val invoiceId: UUID = UUID.randomUUID(),
    @Column(nullable = false) val amount: BigDecimal = BigDecimal.ZERO,
    @Column(name = "payment_mode", nullable = false) val paymentMode: String = "UPI",
    @Column(name = "transaction_ref") val transactionRef: String? = null,
    @Column(nullable = false) var status: String = "SUCCESS",
    @Column(name = "collected_by_id") val collectedById: UUID? = null,
    @Column(name = "paid_at", nullable = false) val paidAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "pmjay_claims")
class PmjayClaim(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "claim_number", nullable = false) val claimNumber: String = "",
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "pmjay_card_id", nullable = false) val pmjayCardId: String = "",
    @Column(name = "hbp_package_code", nullable = false) val hbpPackageCode: String = "",
    @Column(name = "package_name", nullable = false) val packageName: String = "",
    @Column(name = "claim_amount", nullable = false) val claimAmount: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) var status: String = "PRE_AUTH_REQUESTED",
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

interface InvoiceRepository : JpaRepository<Invoice, UUID> {
    fun findAllByHospitalIdOrderByIssuedAtDesc(hospitalId: UUID): List<Invoice>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): Invoice?
    fun countByHospitalId(hospitalId: UUID): Long
}

interface PaymentRepository : JpaRepository<Payment, UUID> {
    fun findAllByHospitalIdAndStatus(hospitalId: UUID, status: String = "SUCCESS"): List<Payment>
}

interface PmjayClaimRepository : JpaRepository<PmjayClaim, UUID> {
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<PmjayClaim>
    fun countByHospitalId(hospitalId: UUID): Long
}

data class CreateInvoiceRequest(
    val patientId: UUID,
    val appointmentId: UUID? = null,
    val doctorId: UUID? = null,
    val invoiceType: String = "OPD_CONSULTATION",
    val totalAmount: BigDecimal
)

data class PayInvoiceRequest(val amount: BigDecimal, val paymentMode: String = "UPI", val transactionRef: String? = null)

data class CreatePmjayClaimRequest(
    val patientId: UUID,
    val pmjayCardId: String,
    val hbpPackageCode: String,
    val packageName: String,
    val claimAmount: BigDecimal
)

@RestController
@RequestMapping("/api/v1")
class FinanceAnalyticsController(
    private val invoiceRepo: InvoiceRepository,
    private val paymentRepo: PaymentRepository,
    private val pmjayRepo: PmjayClaimRepository,
    private val patientRepo: PatientRepository,
    private val appointmentRepo: AppointmentRepository,
    private val departmentRepo: DepartmentRepository,
    private val userRepo: PlatformUserRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId ?: throw IllegalStateException("Active hospital context required")

    @GetMapping("/billing/invoices")
    @Transactional(readOnly = true)
    fun listInvoices(): List<Invoice> {
        rlsEnforcer.applyCurrentContext()
        return invoiceRepo.findAllByHospitalIdOrderByIssuedAtDesc(requireHospitalId())
    }

    @PostMapping("/billing/invoices")
    @Transactional
    fun createInvoice(@RequestBody req: CreateInvoiceRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val seq = invoiceRepo.countByHospitalId(hospitalId) + 1
        val invNo = "INV-${Year.now().value}-${seq.toString().padStart(5, '0')}"
        val saved = invoiceRepo.save(
            Invoice(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                invoiceNumber = invNo,
                patientId = req.patientId,
                appointmentId = req.appointmentId,
                doctorId = req.doctorId ?: ctx.userId,
                invoiceType = req.invoiceType.uppercase(),
                totalAmount = req.totalAmount
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @PostMapping("/billing/invoices/{id}/pay")
    @Transactional
    fun payInvoice(@PathVariable id: UUID, @RequestBody req: PayInvoiceRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val invoice = invoiceRepo.findByIdAndHospitalId(id, hospitalId)
            ?: return ResponseEntity.notFound().build()

        if (invoice.status == "CANCELLED" || invoice.status == "REFUNDED") {
            return ResponseEntity.badRequest().body(mapOf("error" to "Cannot collect payment on ${invoice.status} invoice"))
        }
        val remaining = invoice.totalAmount.subtract(invoice.paidAmount)
        if (req.amount <= BigDecimal.ZERO || req.amount > remaining) {
            return ResponseEntity.badRequest().body(mapOf("error" to "Invalid amount. Outstanding balance is ₹$remaining"))
        }

        paymentRepo.save(
            Payment(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                invoiceId = invoice.id,
                amount = req.amount,
                paymentMode = req.paymentMode.uppercase(),
                transactionRef = req.transactionRef,
                collectedById = ctx.userId
            )
        )
        invoice.paidAmount = invoice.paidAmount.add(req.amount)
        invoice.status = if (invoice.paidAmount >= invoice.totalAmount) "PAID" else "PARTIAL"
        return ResponseEntity.ok(invoiceRepo.save(invoice))
    }

    /**
     * Audited OPD Performance & Consultation Revenue Report (Read-Only).
     * Excludes cancelled/refunded invoices and calculates live doctor-wise totals.
     */
    @GetMapping("/analytics/opd-census")
    @Transactional(readOnly = true)
    fun opdCensusReport(
        @RequestParam(required = false) fromDate: LocalDate?,
        @RequestParam(required = false) toDate: LocalDate?
    ): Map<String, Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        val start = fromDate ?: LocalDate.now().minusDays(30)
        val end = toDate ?: LocalDate.now()

        val allAppointments = appointmentRepo.findAll().filter {
            it.hospitalId == hospitalId && !it.appointmentDate.isBefore(start) && !it.appointmentDate.isAfter(end)
        }
        val validInvoices = invoiceRepo.findAllByHospitalIdOrderByIssuedAtDesc(hospitalId).filter {
            val d = it.issuedAt.toLocalDate()
            it.invoiceType == "OPD_CONSULTATION" &&
                it.status != "CANCELLED" && it.status != "REFUNDED" &&
                !d.isBefore(start) && !d.isAfter(end)
        }

        val totalConsultations = allAppointments.size
        val completed = allAppointments.count { it.status == "COMPLETED" }
        val completionRate = if (totalConsultations > 0) {
            BigDecimal(completed * 100).divide(BigDecimal(totalConsultations), 1, RoundingMode.HALF_UP)
        } else BigDecimal.ZERO

        val billedRevenue = validInvoices.fold(BigDecimal.ZERO) { acc, i -> acc.add(i.totalAmount) }
        val collectedRevenue = validInvoices.fold(BigDecimal.ZERO) { acc, i -> acc.add(i.paidAmount) }
        val outstandingBalance = billedRevenue.subtract(collectedRevenue).max(BigDecimal.ZERO)

        val deptNames = departmentRepo.findAllByHospitalIdAndIsActiveTrueOrderByNameAsc(hospitalId)
            .associate { it.id to it.name }
        val userNames = userRepo.findAll().associate { it.id to "${it.firstName} ${it.lastName}".trim() }

        val doctorIds = (allAppointments.map { it.doctorId } + validInvoices.mapNotNull { it.doctorId }).toSet()
        val doctorBreakdown = doctorIds.map { docId ->
            val docAppts = allAppointments.filter { it.doctorId == docId }
            val docInvoices = validInvoices.filter { it.doctorId == docId }
            val docBilled = docInvoices.fold(BigDecimal.ZERO) { acc, i -> acc.add(i.totalAmount) }
            val docCollected = docInvoices.fold(BigDecimal.ZERO) { acc, i -> acc.add(i.paidAmount) }
            val deptName = docAppts.firstOrNull()?.departmentId?.let { deptNames[it] } ?: "General OPD"
            mapOf(
                "doctorId" to docId,
                "doctorName" to (userNames[docId] ?: "Attending Physician"),
                "department" to deptName,
                "total" to docAppts.size,
                "completed" to docAppts.count { it.status == "COMPLETED" },
                "walkIns" to docAppts.count { it.isWalkIn },
                "billedRevenue" to docBilled,
                "collectedRevenue" to docCollected
            )
        }.sortedByDescending { it["total"] as Int }

        return mapOf(
            "fromDate" to start.toString(),
            "toDate" to end.toString(),
            "totalConsultations" to totalConsultations,
            "completedConsultations" to completed,
            "completionRatePercent" to completionRate,
            "invoiceCount" to validInvoices.size,
            "billedRevenue" to billedRevenue,
            "collectedRevenue" to collectedRevenue,
            "outstandingBalance" to outstandingBalance,
            "doctors" to doctorBreakdown
        )
    }

    @GetMapping("/insurance/pmjay")
    @Transactional(readOnly = true)
    fun listPmjayClaims(): List<PmjayClaim> {
        rlsEnforcer.applyCurrentContext()
        return pmjayRepo.findAllByHospitalIdOrderByCreatedAtDesc(requireHospitalId())
    }

    @PostMapping("/insurance/pmjay")
    @Transactional
    fun createPmjayClaim(@RequestBody req: CreatePmjayClaimRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        if (req.claimAmount > BigDecimal("500000.00")) {
            return ResponseEntity.badRequest().body(mapOf("error" to "PM-JAY annual family cap is ₹5,00,000"))
        }
        val seq = pmjayRepo.countByHospitalId(hospitalId) + 1
        val claimNo = "PMJAY-${Year.now().value}-${seq.toString().padStart(5, '0')}"
        val saved = pmjayRepo.save(
            PmjayClaim(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                claimNumber = claimNo,
                patientId = req.patientId,
                pmjayCardId = req.pmjayCardId.trim(),
                hbpPackageCode = req.hbpPackageCode.trim(),
                packageName = req.packageName.trim(),
                claimAmount = req.claimAmount
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }
}
