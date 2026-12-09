package com.meruguglobal.hms.operations

import com.meruguglobal.hms.clinical.AppointmentRepository
import com.meruguglobal.hms.clinical.EmrEncounterRepository
import com.meruguglobal.hms.clinical.Patient
import com.meruguglobal.hms.clinical.PatientRepository
import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.RbacRole
import com.meruguglobal.hms.common.TenantContextHolder
import com.meruguglobal.hms.diagnostics.LabOrderRepository
import com.meruguglobal.hms.finance.InvoiceRepository
import com.meruguglobal.hms.platform.*
import com.meruguglobal.hms.security.JwtService
import jakarta.persistence.*
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.Year
import java.util.UUID

@Entity
@Table(name = "biomedical_assets")
class BiomedicalAsset(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "asset_tag", nullable = false) val assetTag: String = "",
    @Column(name = "equipment_name", nullable = false) val equipmentName: String = "",
    @Column(nullable = false) val category: String = "DIAGNOSTIC",
    val location: String? = null,
    @Column(nullable = false) var status: String = "OPERATIONAL",
    @Column(name = "next_service_date") var nextServiceDate: LocalDate? = null,
)

@Entity
@Table(name = "ledger_entries")
class LedgerEntry(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "entry_number", nullable = false) val entryNumber: String = "",
    @Column(name = "account_head", nullable = false) val accountHead: String = "",
    @Column(name = "entry_type", nullable = false) val entryType: String = "INCOME",
    @Column(nullable = false) val amount: BigDecimal = BigDecimal.ZERO,
    val description: String? = null,
    @Column(name = "recorded_by_id") val recordedById: UUID? = null,
    @Column(name = "entry_date", nullable = false) val entryDate: LocalDate = LocalDate.now(),
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

interface BiomedicalAssetRepository : JpaRepository<BiomedicalAsset, UUID> {
    fun findAllByHospitalIdOrderByEquipmentNameAsc(hospitalId: UUID): List<BiomedicalAsset>
    fun countByHospitalId(hospitalId: UUID): Long
}

interface LedgerEntryRepository : JpaRepository<LedgerEntry, UUID> {
    fun findAllByHospitalIdOrderByEntryDateDesc(hospitalId: UUID): List<LedgerEntry>
    fun countByHospitalId(hospitalId: UUID): Long
}

data class AddAssetRequest(val equipmentName: String, val category: String = "DIAGNOSTIC", val location: String? = null)
data class AddLedgerRequest(val accountHead: String, val entryType: String, val amount: BigDecimal, val description: String? = null)
data class UpdateHospitalStatusRequest(val status: String)
data class PatientSelfRegisterRequest(
    val firstName: String,
    val lastName: String,
    val email: String,
    val password: String,
    val phone: String,
    val gender: String = "OTHER",
    val hospitalCode: String = "AURA-HYD"
)

@RestController
@RequestMapping("/api/v1")
class OperationsLedgerPortalController(
    private val assetRepo: BiomedicalAssetRepository,
    private val ledgerRepo: LedgerEntryRepository,
    private val hospitalRepo: HospitalRepository,
    private val branchRepo: HospitalBranchRepository,
    private val userRepo: PlatformUserRepository,
    private val membershipRepo: HospitalMembershipRepository,
    private val patientRepo: PatientRepository,
    private val appointmentRepo: AppointmentRepository,
    private val encounterRepo: EmrEncounterRepository,
    private val labOrderRepo: LabOrderRepository,
    private val invoiceRepo: InvoiceRepository,
    private val passwordEncoder: PasswordEncoder,
    private val jwtService: JwtService,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId ?: throw IllegalStateException("Active hospital context required")

    // --- Biomedical Assets & Maintenance ---
    @GetMapping("/operations/assets")
    @Transactional(readOnly = true)
    fun listAssets(): List<BiomedicalAsset> {
        rlsEnforcer.applyCurrentContext()
        return assetRepo.findAllByHospitalIdOrderByEquipmentNameAsc(requireHospitalId())
    }

    @PostMapping("/operations/assets")
    @Transactional
    fun addAsset(@RequestBody req: AddAssetRequest): ResponseEntity<BiomedicalAsset> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val seq = assetRepo.countByHospitalId(hospitalId) + 1
        val saved = assetRepo.save(
            BiomedicalAsset(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                assetTag = "BIO-${seq.toString().padStart(4, '0')}",
                equipmentName = req.equipmentName.trim(),
                category = req.category.uppercase(),
                location = req.location?.trim()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    // --- General Ledger & Profit/Loss ---
    @GetMapping("/finance/ledger")
    @Transactional(readOnly = true)
    fun listLedger(): Map<String, Any> {
        rlsEnforcer.applyCurrentContext()
        val entries = ledgerRepo.findAllByHospitalIdOrderByEntryDateDesc(requireHospitalId())
        val income = entries.filter { it.entryType == "INCOME" }.fold(BigDecimal.ZERO) { a, e -> a.add(e.amount) }
        val expense = entries.filter { it.entryType == "EXPENSE" }.fold(BigDecimal.ZERO) { a, e -> a.add(e.amount) }
        return mapOf(
            "totalIncome" to income,
            "totalExpense" to expense,
            "netSurplus" to income.subtract(expense),
            "entries" to entries
        )
    }

    @PostMapping("/finance/ledger")
    @Transactional
    fun addLedgerEntry(@RequestBody req: AddLedgerRequest): ResponseEntity<LedgerEntry> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val seq = ledgerRepo.countByHospitalId(hospitalId) + 1
        val saved = ledgerRepo.save(
            LedgerEntry(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                entryNumber = "GL-${Year.now().value}-${seq.toString().padStart(5, '0')}",
                accountHead = req.accountHead.trim(),
                entryType = req.entryType.uppercase(),
                amount = req.amount,
                description = req.description?.trim(),
                recordedById = ctx.userId
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    // --- Public Branded Hospital Portal (/h/:hospitalCode) ---
    @GetMapping("/public/hospitals/{hospitalCode}")
    @Transactional(readOnly = true)
    fun publicHospitalByCode(@PathVariable hospitalCode: String): ResponseEntity<Any> {
        val h = hospitalRepo.findByHospitalCode(hospitalCode.uppercase())
            ?: return ResponseEntity.notFound().build()
        return ResponseEntity.ok(
            mapOf(
                "id" to h.id,
                "hospitalName" to h.hospitalName,
                "hospitalCode" to h.hospitalCode,
                "city" to h.city,
                "state" to h.state,
                "phone" to h.phone,
                "status" to h.status
            )
        )
    }

    // --- Platform Super Admin Approve / Suspend Hospital ---
    @PatchMapping("/platform/hospitals/{id}/status")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    @Transactional
    fun updateHospitalStatus(@PathVariable id: UUID, @RequestBody req: UpdateHospitalStatusRequest): ResponseEntity<Any> {
        val h = hospitalRepo.findById(id).orElse(null) ?: return ResponseEntity.notFound().build()
        h.status = req.status.uppercase()
        hospitalRepo.save(h)
        return ResponseEntity.ok(mapOf("id" to h.id, "hospitalName" to h.hospitalName, "status" to h.status))
    }

    // --- Public Patient Self-Registration (Validated 10-digit Mobile + Alphabetic Name) ---
    @PostMapping("/auth/register-patient")
    @Transactional
    fun registerPatientSelf(@RequestBody req: PatientSelfRegisterRequest): ResponseEntity<Any> {
        val nameRegex = Regex("^[A-Za-z][A-Za-z .'-]{0,99}$")
        if (!nameRegex.matches(req.firstName.trim()) || !nameRegex.matches(req.lastName.trim())) {
            return ResponseEntity.badRequest().body(mapOf("error" to "Name must contain valid alphabetic characters only"))
        }
        val cleanedPhone = req.phone.replace(Regex("[\\s-]"), "")
        if (!Regex("^(?:\\+91)?[6-9]\\d{9}$").matches(cleanedPhone)) {
            return ResponseEntity.badRequest().body(mapOf("error" to "Enter a valid 10-digit Indian mobile number"))
        }
        if (userRepo.findByEmailIgnoreCase(req.email.trim()) != null) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("error" to "An account with this email already exists"))
        }
        val hospital = hospitalRepo.findByHospitalCode(req.hospitalCode.uppercase())
            ?: hospitalRepo.findByHospitalCode("AURA-HYD")
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Hospital not found"))

        val hq = branchRepo.findAllByHospitalIdAndIsActiveTrue(hospital.id).firstOrNull()
        val user = userRepo.save(
            PlatformUser(
                email = req.email.trim().lowercase(),
                passwordHash = passwordEncoder.encode(req.password),
                firstName = req.firstName.trim(),
                lastName = req.lastName.trim(),
                phone = cleanedPhone
            )
        )
        membershipRepo.save(
            HospitalMembership(
                hospital = hospital,
                branchId = hq?.id,
                user = user,
                role = RbacRole.PATIENT,
                isPrimary = true
            )
        )
        val seq = patientRepo.countByHospitalId(hospital.id) + 1
        val mrn = "MRN-${Year.now().value}-${seq.toString().padStart(5, '0')}"
        patientRepo.save(
            Patient(
                hospitalId = hospital.id,
                branchId = hq?.id,
                mrn = mrn,
                firstName = req.firstName.trim(),
                lastName = req.lastName.trim(),
                gender = req.gender.uppercase(),
                phone = cleanedPhone,
                email = user.email
            )
        )
        val token = jwtService.generateToken(user.id, user.email, hospital.id, hq?.id, RbacRole.PATIENT, false)
        return ResponseEntity.status(HttpStatus.CREATED).body(
            mapOf("accessToken" to token, "mrn" to mrn, "email" to user.email, "role" to "PATIENT")
        )
    }

    // --- Patient Portal Overview (Own Health Summary) ---
    @GetMapping("/patient-portal/overview")
    @Transactional(readOnly = true)
    fun patientPortalOverview(): Map<String, Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val user = userRepo.findById(ctx.userId).orElse(null)
        val patient = patientRepo.findAllByHospitalIdAndIsActiveTrueOrderByCreatedAtDesc(hospitalId)
            .firstOrNull { it.email.equals(user?.email, ignoreCase = true) }

        val appts = if (patient != null) appointmentRepo.findAll().filter { it.patientId == patient.id } else emptyList()
        val encs = if (patient != null) encounterRepo.findAllByHospitalIdAndPatientIdOrderByCreatedAtDesc(hospitalId, patient.id) else emptyList()
        val labs = if (patient != null) labOrderRepo.findAllByHospitalIdOrderByCreatedAtDesc(hospitalId).filter { it.patientId == patient.id } else emptyList()
        val invs = if (patient != null) invoiceRepo.findAllByHospitalIdOrderByIssuedAtDesc(hospitalId).filter { it.patientId == patient.id } else emptyList()

        return mapOf(
            "patient" to (patient ?: mapOf("mrn" to "Pending", "firstName" to (user?.firstName ?: "Patient"))),
            "appointments" to appts,
            "prescriptions" to encs,
            "labReports" to labs,
            "invoices" to invs
        )
    }
}
