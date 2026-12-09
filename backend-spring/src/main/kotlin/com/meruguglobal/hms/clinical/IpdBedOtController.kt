package com.meruguglobal.hms.clinical

import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.time.OffsetDateTime
import java.time.Year
import java.util.UUID

data class AdmitPatientRequest(
    val patientId: UUID,
    val wardId: UUID,
    val bedId: UUID,
    val attendingDoctorId: UUID? = null,
    val admissionReason: String
)

data class DischargeRequest(
    val dischargeSummary: String
)

data class CreateOtScheduleRequest(
    val patientId: UUID,
    val surgeonId: UUID? = null,
    val otRoom: String,
    val procedureName: String,
    val anesthesiaType: String = "GENERAL",
    val scheduledStart: OffsetDateTime,
    val scheduledEnd: OffsetDateTime,
    val notes: String? = null
)

@RestController
@RequestMapping("/api/v1")
class IpdBedOtController(
    private val wardRepo: WardRepository,
    private val bedRepo: BedRepository,
    private val admissionRepo: IpdAdmissionRepository,
    private val otRepo: OtScheduleRepository,
    private val patientRepo: PatientRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId
            ?: throw IllegalStateException("Active hospital context is required")

    @GetMapping("/ipd/wards")
    @Transactional(readOnly = true)
    fun listWards(): List<Ward> {
        rlsEnforcer.applyCurrentContext()
        return wardRepo.findAllByHospitalIdAndIsActiveTrueOrderByNameAsc(requireHospitalId())
    }

    @GetMapping("/ipd/beds")
    @Transactional(readOnly = true)
    fun listBeds(): List<Bed> {
        rlsEnforcer.applyCurrentContext()
        return bedRepo.findAllByHospitalIdOrderByBedNumberAsc(requireHospitalId())
    }

    @GetMapping("/ipd/admissions")
    @Transactional(readOnly = true)
    fun listAdmissions(): List<IpdAdmission> {
        rlsEnforcer.applyCurrentContext()
        return admissionRepo.findAllByHospitalIdOrderByAdmittedAtDesc(requireHospitalId())
    }

    @PostMapping("/ipd/admissions")
    @Transactional
    fun admitPatient(@RequestBody req: AdmitPatientRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val bed = bedRepo.findByIdAndHospitalId(req.bedId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Bed not found"))
        if (bed.status != "AVAILABLE") {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(mapOf("error" to "Bed ${bed.bedNumber} is currently ${bed.status}"))
        }

        bed.status = "OCCUPIED"
        bedRepo.save(bed)

        val seq = admissionRepo.countByHospitalId(hospitalId) + 1
        val admissionNo = "IPD-${Year.now().value}-${seq.toString().padStart(5, '0')}"

        val admission = admissionRepo.save(
            IpdAdmission(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                admissionNumber = admissionNo,
                patientId = req.patientId,
                attendingDoctorId = req.attendingDoctorId ?: ctx.userId,
                wardId = req.wardId,
                bedId = req.bedId,
                admissionReason = req.admissionReason.trim()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(admission)
    }

    @PostMapping("/ipd/admissions/{id}/discharge")
    @Transactional
    fun dischargePatient(
        @PathVariable id: UUID,
        @RequestBody req: DischargeRequest
    ): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val hospitalId = requireHospitalId()
        val admission = admissionRepo.findByIdAndHospitalId(id, hospitalId)
            ?: return ResponseEntity.notFound().build()

        admission.status = "DISCHARGED"
        admission.dischargedAt = OffsetDateTime.now()
        admission.dischargeSummary = req.dischargeSummary.trim()
        admissionRepo.save(admission)

        bedRepo.findByIdAndHospitalId(admission.bedId, hospitalId)?.let { bed ->
            bed.status = "CLEANING"
            bedRepo.save(bed)
        }
        return ResponseEntity.ok(admission)
    }

    @GetMapping("/ot/schedules")
    @Transactional(readOnly = true)
    fun listOtSchedules(): List<OtSchedule> {
        rlsEnforcer.applyCurrentContext()
        return otRepo.findAllByHospitalIdOrderByScheduledStartAsc(requireHospitalId())
    }

    @PostMapping("/ot/schedules")
    @Transactional
    fun createOtSchedule(@RequestBody req: CreateOtScheduleRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val saved = otRepo.save(
            OtSchedule(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                patientId = req.patientId,
                surgeonId = req.surgeonId ?: ctx.userId,
                otRoom = req.otRoom.trim(),
                procedureName = req.procedureName.trim(),
                anesthesiaType = req.anesthesiaType,
                scheduledStart = req.scheduledStart,
                scheduledEnd = req.scheduledEnd,
                notes = req.notes?.trim()
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }
}
