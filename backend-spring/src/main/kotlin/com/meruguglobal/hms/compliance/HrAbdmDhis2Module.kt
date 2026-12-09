package com.meruguglobal.hms.compliance

import com.meruguglobal.hms.clinical.AppointmentRepository
import com.meruguglobal.hms.clinical.EmrEncounterRepository
import com.meruguglobal.hms.clinical.IpdAdmissionRepository
import com.meruguglobal.hms.clinical.PatientRepository
import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import jakarta.persistence.*
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

@Entity
@Table(name = "hr_employees")
class HrEmployee(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "employee_code", nullable = false) val employeeCode: String = "",
    @Column(name = "full_name", nullable = false) val fullName: String = "",
    @Column(name = "role_title", nullable = false) val roleTitle: String = "",
    @Column(name = "department_name") val departmentName: String? = null,
    @Column(name = "monthly_salary", nullable = false) val monthlySalary: BigDecimal = BigDecimal("35000.00"),
    @Column(name = "duty_shift", nullable = false) val dutyShift: String = "MORNING",
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "payroll_runs")
class PayrollRun(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "payroll_month", nullable = false) val payrollMonth: String = "",
    @Column(name = "total_employees", nullable = false) val totalEmployees: Int = 0,
    @Column(name = "total_disbursed", nullable = false) val totalDisbursed: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) val status: String = "PROCESSED",
    @Column(name = "processed_at", nullable = false) val processedAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "abdm_consents")
class AbdmConsent(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "consent_request_id", nullable = false) val consentRequestId: String = "",
    @Column(name = "requester_name", nullable = false) val requesterName: String = "",
    @Column(nullable = false) val purpose: String = "CAREMGT",
    @Column(name = "hi_types", nullable = false) val hiTypes: String = "OPConsultation,Prescription,DiagnosticReport",
    @Column(nullable = false) var status: String = "REQUESTED",
    @Column(name = "expiry_at", nullable = false) val expiryAt: OffsetDateTime = OffsetDateTime.now().plusDays(30),
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

interface HrEmployeeRepository : JpaRepository<HrEmployee, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByFullNameAsc(hospitalId: UUID): List<HrEmployee>
    fun countByHospitalId(hospitalId: UUID): Long
}

interface PayrollRunRepository : JpaRepository<PayrollRun, UUID> {
    fun findAllByHospitalIdOrderByPayrollMonthDesc(hospitalId: UUID): List<PayrollRun>
}

interface AbdmConsentRepository : JpaRepository<AbdmConsent, UUID> {
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<AbdmConsent>
}

data class AddEmployeeRequest(
    val fullName: String,
    val roleTitle: String,
    val departmentName: String? = null,
    val monthlySalary: BigDecimal,
    val dutyShift: String = "MORNING"
)

data class CreateConsentRequest(
    val patientId: UUID,
    val requesterName: String,
    val purpose: String = "CAREMGT"
)

@RestController
@RequestMapping("/api/v1")
class HrAbdmDhis2Controller(
    private val hrRepo: HrEmployeeRepository,
    private val payrollRepo: PayrollRunRepository,
    private val consentRepo: AbdmConsentRepository,
    private val patientRepo: PatientRepository,
    private val encounterRepo: EmrEncounterRepository,
    private val appointmentRepo: AppointmentRepository,
    private val admissionRepo: IpdAdmissionRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId ?: throw IllegalStateException("Active hospital context required")

    // --- HR & Payroll ---
    @GetMapping("/hr/employees")
    @Transactional(readOnly = true)
    fun listEmployees(): List<HrEmployee> {
        rlsEnforcer.applyCurrentContext()
        return hrRepo.findAllByHospitalIdAndIsActiveTrueOrderByFullNameAsc(requireHospitalId())
    }

    @PostMapping("/hr/employees")
    @Transactional
    fun addEmployee(@RequestBody req: AddEmployeeRequest): ResponseEntity<HrEmployee> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val seq = hrRepo.countByHospitalId(hospitalId) + 1
        val saved = hrRepo.save(
            HrEmployee(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                employeeCode = "EMP-${seq.toString().padStart(4, '0')}",
                fullName = req.fullName.trim(),
                roleTitle = req.roleTitle.trim(),
                departmentName = req.departmentName?.trim(),
                monthlySalary = req.monthlySalary,
                dutyShift = req.dutyShift.uppercase()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @GetMapping("/hr/payroll")
    @Transactional(readOnly = true)
    fun listPayrollRuns(): List<PayrollRun> {
        rlsEnforcer.applyCurrentContext()
        return payrollRepo.findAllByHospitalIdOrderByPayrollMonthDesc(requireHospitalId())
    }

    @PostMapping("/hr/payroll/run")
    @Transactional
    fun runMonthlyPayroll(@RequestParam(required = false) month: String?): ResponseEntity<PayrollRun> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        val targetMonth = month ?: LocalDate.now().format(DateTimeFormatter.ofPattern("yyyy-MM"))
        val employees = hrRepo.findAllByHospitalIdAndIsActiveTrueOrderByFullNameAsc(hospitalId)
        val totalDisbursed = employees.fold(BigDecimal.ZERO) { acc, e -> acc.add(e.monthlySalary) }
        val saved = payrollRepo.save(
            PayrollRun(
                hospitalId = hospitalId,
                payrollMonth = targetMonth,
                totalEmployees = employees.size,
                totalDisbursed = totalDisbursed
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    // --- ABHA / ABDM v3 & NRCeS FHIR R4 ---
    @GetMapping("/abdm/consents")
    @Transactional(readOnly = true)
    fun listConsents(): List<AbdmConsent> {
        rlsEnforcer.applyCurrentContext()
        return consentRepo.findAllByHospitalIdOrderByCreatedAtDesc(requireHospitalId())
    }

    @PostMapping("/abdm/consents")
    @Transactional
    fun requestConsent(@RequestBody req: CreateConsentRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val saved = consentRepo.save(
            AbdmConsent(
                hospitalId = hospitalId,
                patientId = req.patientId,
                consentRequestId = "HIECM-${UUID.randomUUID().toString().take(8).uppercase()}",
                requesterName = req.requesterName.trim(),
                purpose = req.purpose.uppercase()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @GetMapping("/abdm/fhir/bundle/{patientId}")
    @Transactional(readOnly = true)
    fun generateFhirR4Bundle(@PathVariable patientId: UUID): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        val patient = patientRepo.findByIdAndHospitalId(patientId, hospitalId)
            ?: return ResponseEntity.notFound().build()
        val encounters = encounterRepo.findAllByHospitalIdAndPatientIdOrderByCreatedAtDesc(hospitalId, patientId)

        val bundle = mapOf(
            "resourceType" to "Bundle",
            "id" to UUID.randomUUID().toString(),
            "meta" to mapOf("profile" to listOf("https://nrces.in/ndhm/fhir/r4/StructureDefinition/DocumentBundle")),
            "type" to "document",
            "timestamp" to OffsetDateTime.now().toString(),
            "entry" to listOf(
                mapOf(
                    "resource" to mapOf(
                        "resourceType" to "Patient",
                        "id" to patient.id.toString(),
                        "identifier" to listOf(
                            mapOf("system" to "https://healthid.abdm.gov.in", "value" to (patient.abhaNumber ?: patient.mrn))
                        ),
                        "name" to listOf(mapOf("text" to "${patient.firstName} ${patient.lastName}")),
                        "gender" to patient.gender.lowercase()
                    )
                )
            ) + encounters.map { enc ->
                mapOf(
                    "resource" to mapOf(
                        "resourceType" to "Encounter",
                        "id" to enc.id.toString(),
                        "status" to "finished",
                        "class" to mapOf("code" to enc.encounterType),
                        "reasonCode" to listOf(mapOf("text" to (enc.diagnosis ?: enc.chiefComplaint ?: "Consultation")))
                    )
                )
            }
        )
        return ResponseEntity.ok(bundle)
    }

    // --- DHIS2 Zero-PII Aggregate Public Health Reporting ---
    @GetMapping("/dhis2/data-value-set")
    @Transactional(readOnly = true)
    fun dhis2AggregateExport(@RequestParam(required = false) period: String?): Map<String, Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        val targetPeriod = period ?: LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMM"))
        val totalPatients = patientRepo.countByHospitalId(hospitalId)
        val todayOpd = appointmentRepo.countByHospitalIdAndAppointmentDate(hospitalId, LocalDate.now())
        val totalIpd = admissionRepo.countByHospitalId(hospitalId)

        return mapOf(
            "dataSet" to "MERUGU_HMIS_MONTHLY_AGGREGATE",
            "period" to targetPeriod,
            "orgUnit" to hospitalId.toString(),
            "piiFree" to true,
            "dataValues" to listOf(
                mapOf("dataElement" to "HMIS_REGISTERED_PATIENTS_TOTAL", "value" to totalPatients.toString()),
                mapOf("dataElement" to "HMIS_OPD_VISITS_TODAY", "value" to todayOpd.toString()),
                mapOf("dataElement" to "HMIS_IPD_ADMISSIONS_TOTAL", "value" to totalIpd.toString())
            )
        )
    }
}
