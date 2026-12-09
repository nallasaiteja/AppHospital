package com.meruguglobal.hms.clinical

import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.time.LocalDate
import java.util.UUID

data class CreateEmrEncounterRequest(
    val patientId: UUID,
    val appointmentId: UUID? = null,
    val encounterType: String = "OPD",
    val chiefComplaint: String? = null,
    val vitalsJson: Map<String, Any?> = emptyMap(),
    val clinicalNotes: String? = null,
    val icd10Code: String? = null,
    val diagnosis: String? = null,
    val prescriptionsJson: List<Map<String, Any?>> = emptyList(),
    val labOrdersJson: List<Map<String, Any?>> = emptyList(),
    val followUpDate: LocalDate? = null,
    val markAppointmentCompleted: Boolean = true
)

@RestController
@RequestMapping("/api/v1/emr")
class EmrController(
    private val emrRepo: EmrEncounterRepository,
    private val patientRepo: PatientRepository,
    private val appointmentRepo: AppointmentRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId
            ?: throw IllegalStateException("Active hospital context is required")

    @GetMapping("/encounters")
    @Transactional(readOnly = true)
    fun listEncounters(@RequestParam(required = false) patientId: UUID?): List<EmrEncounter> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        return if (patientId != null) {
            emrRepo.findAllByHospitalIdAndPatientIdOrderByCreatedAtDesc(hospitalId, patientId)
        } else {
            emrRepo.findAllByHospitalIdOrderByCreatedAtDesc(hospitalId)
        }
    }

    @PostMapping("/encounters")
    @Transactional
    fun createEncounter(@RequestBody req: CreateEmrEncounterRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(mapOf("error" to "Patient not found in active hospital"))

        val saved = emrRepo.save(
            EmrEncounter(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                patientId = req.patientId,
                appointmentId = req.appointmentId,
                doctorId = ctx.userId,
                encounterType = req.encounterType.uppercase(),
                chiefComplaint = req.chiefComplaint?.trim(),
                vitalsJson = req.vitalsJson,
                clinicalNotes = req.clinicalNotes?.trim(),
                icd10Code = req.icd10Code?.trim(),
                diagnosis = req.diagnosis?.trim(),
                prescriptionsJson = req.prescriptionsJson,
                labOrdersJson = req.labOrdersJson,
                followUpDate = req.followUpDate
            )
        )

        if (req.markAppointmentCompleted && req.appointmentId != null) {
            appointmentRepo.findByIdAndHospitalId(req.appointmentId, hospitalId)?.let { appt ->
                appt.status = "COMPLETED"
                appointmentRepo.save(appt)
            }
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }
}
