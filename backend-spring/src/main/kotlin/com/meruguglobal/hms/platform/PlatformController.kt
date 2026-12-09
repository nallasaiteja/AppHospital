package com.meruguglobal.hms.platform

import com.meruguglobal.hms.common.RbacRole
import jakarta.validation.Valid
import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotBlank
import org.springframework.boot.CommandLineRunner
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.time.OffsetDateTime
import java.util.UUID

data class CreateDemoRequestDto(
    @field:NotBlank val fullName: String,
    @field:Email @field:NotBlank val workEmail: String,
    @field:NotBlank val phone: String,
    @field:NotBlank val hospitalName: String,
    val city: String? = null,
    val bedCount: String? = null,
    val selectedPlan: String? = null,
    val notes: String? = null
)

@RestController
@RequestMapping("/api/v1")
class PlatformController(
    private val planRepo: SubscriptionPlanRepository,
    private val hospitalRepo: HospitalRepository,
    private val demoRepo: DemoRequestRepository,
    private val userRepo: PlatformUserRepository
) {
    @GetMapping("/health")
    fun health(): Map<String, Any> = mapOf(
        "status" to "UP",
        "service" to "merugu-hms-backend",
        "stack" to "Kotlin + Spring Boot 3.4 + PostgreSQL RLS",
        "timestamp" to OffsetDateTime.now().toString()
    )

    @GetMapping("/platform/plans")
    fun publicPlans(): List<SubscriptionPlan> = planRepo.findAllByIsActiveTrueOrderByPriceAmountAsc()

    @PostMapping("/platform/demo-requests")
    fun submitDemoRequest(@Valid @RequestBody dto: CreateDemoRequestDto): ResponseEntity<DemoRequest> {
        val saved = demoRepo.save(
            DemoRequest(
                fullName = dto.fullName.trim(),
                workEmail = dto.workEmail.trim().lowercase(),
                phone = dto.phone.trim(),
                hospitalName = dto.hospitalName.trim(),
                city = dto.city?.trim(),
                bedCount = dto.bedCount?.trim(),
                selectedPlan = dto.selectedPlan?.trim(),
                notes = dto.notes?.trim()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @GetMapping("/platform/demo-requests")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN') or hasRole('SUPER_ADMIN')")
    fun listDemoRequests(): List<DemoRequest> = demoRepo.findAllByOrderByCreatedAtDesc()

    @GetMapping("/platform/hospitals")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    fun listHospitals(): List<Map<String, Any?>> = hospitalRepo.findAll().map { h ->
        mapOf(
            "id" to h.id,
            "hospitalName" to h.hospitalName,
            "hospitalCode" to h.hospitalCode,
            "city" to h.city,
            "state" to h.state,
            "status" to h.status,
            "plan" to h.subscriptionPlan?.name
        )
    }

    @GetMapping("/platform/dashboard")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    fun platformDashboard(): Map<String, Any> = mapOf(
        "totalHospitals" to hospitalRepo.count(),
        "activeHospitals" to hospitalRepo.countByStatus("ACTIVE"),
        "pendingHospitals" to hospitalRepo.countByStatus("PENDING"),
        "suspendedHospitals" to hospitalRepo.countByStatus("SUSPENDED"),
        "totalUsers" to userRepo.count(),
        "newDemoRequests" to demoRepo.countByStatus("NEW"),
        "supportedRolesCount" to RbacRole.entries.size
    )
}

@Component
class DevBootstrapSeeder(
    private val userRepo: PlatformUserRepository,
    private val hospitalRepo: HospitalRepository,
    private val branchRepo: HospitalBranchRepository,
    private val membershipRepo: HospitalMembershipRepository,
    private val passwordEncoder: PasswordEncoder
) : CommandLineRunner {
    @Transactional
    override fun run(vararg args: String?) {
        val auraHospital = hospitalRepo.findByHospitalCode("AURA-HYD") ?: return
        val hqBranch = branchRepo.findAllByHospitalIdAndIsActiveTrue(auraHospital.id).firstOrNull()

        if (userRepo.findByEmailIgnoreCase("platform.admin@meruguglobal.com") == null) {
            userRepo.save(
                PlatformUser(
                    email = "platform.admin@meruguglobal.com",
                    passwordHash = passwordEncoder.encode("MeruguAdmin@123"),
                    firstName = "Merugu",
                    lastName = "Platform Admin",
                    isPlatformSuperAdmin = true
                )
            )
        }

        // Seed all 22 Hospital Roles + Patient matching the production AURA website
        val demoAccounts = listOf(
            Triple("admin.demo@aurahospital.com", "AURA Super Admin", RbacRole.SUPER_ADMIN),
            Triple("hospital.admin@aurahospital.com", "Hospital Admin", RbacRole.HOSPITAL_ADMIN),
            Triple("branch.manager@aurahospital.com", "Branch Manager", RbacRole.BRANCH_MANAGER),
            Triple("medical.director@aurahospital.com", "Dr. Vikram Rao", RbacRole.MEDICAL_DIRECTOR),
            Triple("dept.head@aurahospital.com", "Dr. Ananya Deshmukh", RbacRole.DEPARTMENT_HEAD),
            Triple("doctor.demo@aurahospital.com", "Dr. Priya Varma", RbacRole.DOCTOR),
            Triple("nurse.demo@aurahospital.com", "Sister Kavitha Nair", RbacRole.NURSE),
            Triple("reception.demo@aurahospital.com", "Rohan Kulkarni", RbacRole.RECEPTIONIST),
            Triple("pharmacy.demo@aurahospital.com", "Meera Joshi", RbacRole.PHARMACIST),
            Triple("lab.demo@aurahospital.com", "Arjun Menon", RbacRole.LAB_TECHNICIAN),
            Triple("radiology.demo@aurahospital.com", "Sneha Iyer", RbacRole.RADIOLOGY_TECHNICIAN),
            Triple("inventory.demo@aurahospital.com", "Karan Patel", RbacRole.INVENTORY_MANAGER),
            Triple("procurement.demo@aurahospital.com", "Deepak Verma", RbacRole.PROCUREMENT_OFFICER),
            Triple("billing.demo@aurahospital.com", "Neha Gupta", RbacRole.BILLING_EXECUTIVE),
            Triple("cashier.demo@aurahospital.com", "Suresh Babu", RbacRole.CASHIER),
            Triple("insurance.demo@aurahospital.com", "Divya Sharma", RbacRole.INSURANCE_COORDINATOR),
            Triple("accountant.demo@aurahospital.com", "Ramesh Nair", RbacRole.ACCOUNTANT),
            Triple("finance.demo@aurahospital.com", "Anita Desai", RbacRole.FINANCE_MANAGER),
            Triple("investment.demo@aurahospital.com", "Siddharth Mehta", RbacRole.INVESTMENT_MANAGER),
            Triple("hr.demo@aurahospital.com", "Pooja Reddy", RbacRole.HR_MANAGER),
            Triple("auditor.demo@aurahospital.com", "Rajesh Khanna", RbacRole.AUDITOR),
            Triple("patient.demo@aurahospital.com", "Aarav Sharma", RbacRole.PATIENT),
        )

        demoAccounts.forEachIndexed { idx, (email, fullName, role) ->
            if (userRepo.findByEmailIgnoreCase(email) == null) {
                val parts = fullName.split(" ", limit = 2)
                val savedUser = userRepo.save(
                    PlatformUser(
                        email = email,
                        passwordHash = passwordEncoder.encode("HospitalDemo@123"),
                        firstName = parts[0],
                        lastName = parts.getOrElse(1) { "" },
                        isPlatformSuperAdmin = false
                    )
                )
                membershipRepo.save(
                    HospitalMembership(
                        hospital = auraHospital,
                        branchId = hqBranch?.id,
                        user = savedUser,
                        role = role,
                        employeeId = "AURA-${role.name.take(3)}-${(idx + 1).toString().padStart(3, '0')}",
                        isPrimary = true
                    )
                )
            }
        }
    }
}
