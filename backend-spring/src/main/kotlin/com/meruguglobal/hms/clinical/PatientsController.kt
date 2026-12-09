package com.meruguglobal.hms.clinical

import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Pattern
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.time.LocalDate
import java.time.Year
import java.util.UUID

data class RegisterPatientRequest(
    @field:NotBlank
    @field:Pattern(regexp = "^[A-Za-z][A-Za-z .'-]{0,99}$", message = "First name must contain valid alphabetic characters")
    val firstName: String,
    @field:NotBlank
    @field:Pattern(regexp = "^[A-Za-z][A-Za-z .'-]{0,99}$", message = "Last name must contain valid alphabetic characters")
    val lastName: String,
    val dateOfBirth: LocalDate? = null,
    val gender: String = "OTHER",
    @field:NotBlank val phone: String,
    val email: String? = null,
    val bloodGroup: String? = null,
    val address: String? = null,
    val emergencyContactName: String? = null,
    val emergencyContactPhone: String? = null,
    val allergies: String? = null,
    val abhaNumber: String? = null,
    val abhaAddress: String? = null
)

@RestController
@RequestMapping("/api/v1")
class PatientsController(
    private val patientRepo: PatientRepository,
    private val departmentRepo: DepartmentRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId
            ?: throw IllegalStateException("Active hospital context is required")

    @GetMapping("/departments")
    @Transactional(readOnly = true)
    fun listDepartments(): List<Department> {
        rlsEnforcer.applyCurrentContext()
        return departmentRepo.findAllByHospitalIdAndIsActiveTrueOrderByNameAsc(requireHospitalId())
    }

    @GetMapping("/patients")
    @Transactional(readOnly = true)
    fun listPatients(@RequestParam(required = false) q: String?): List<Patient> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        return if (!q.isNullOrBlank()) {
            patientRepo.searchPatients(hospitalId, q.trim())
        } else {
            patientRepo.findAllByHospitalIdAndIsActiveTrueOrderByCreatedAtDesc(hospitalId)
        }
    }

    @GetMapping("/patients/{id}")
    @Transactional(readOnly = true)
    fun getPatient(@PathVariable id: UUID): ResponseEntity<Patient> {
        rlsEnforcer.applyCurrentContext()
        val patient = patientRepo.findByIdAndHospitalId(id, requireHospitalId())
            ?: return ResponseEntity.notFound().build()
        return ResponseEntity.ok(patient)
    }

    @PostMapping("/patients")
    @Transactional
    fun registerPatient(@Valid @RequestBody req: RegisterPatientRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        val cleanedPhone = req.phone.replace(Regex("[\\s-]"), "")
        if (!Regex("^(?:\\+91)?[6-9]\\d{9}$").matches(cleanedPhone)) {
            return ResponseEntity.badRequest()
                .body(mapOf("error" to "Enter a valid 10-digit Indian mobile number (with optional +91)"))
        }

        val seq = patientRepo.countByHospitalId(hospitalId) + 1
        val mrn = "MRN-${Year.now().value}-${seq.toString().padStart(5, '0')}"

        val saved = patientRepo.save(
            Patient(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                mrn = mrn,
                firstName = req.firstName.trim(),
                lastName = req.lastName.trim(),
                dateOfBirth = req.dateOfBirth,
                gender = req.gender.uppercase(),
                phone = cleanedPhone,
                email = req.email?.trim()?.lowercase(),
                bloodGroup = req.bloodGroup?.trim(),
                address = req.address?.trim(),
                emergencyContactName = req.emergencyContactName?.trim(),
                emergencyContactPhone = req.emergencyContactPhone?.trim(),
                allergies = req.allergies?.trim(),
                abhaNumber = req.abhaNumber?.trim(),
                abhaAddress = req.abhaAddress?.trim()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }
}
