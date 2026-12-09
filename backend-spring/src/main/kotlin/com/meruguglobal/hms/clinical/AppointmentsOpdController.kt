package com.meruguglobal.hms.clinical

import com.meruguglobal.hms.common.PostgresRlsEnforcer
import com.meruguglobal.hms.common.TenantContextHolder
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

data class BookAppointmentRequest(
    val patientId: UUID,
    val doctorId: UUID? = null,
    val departmentId: UUID? = null,
    val appointmentDate: LocalDate = LocalDate.now(),
    val slotTime: String? = "10:00 AM",
    val isWalkIn: Boolean = false,
    val chiefComplaint: String? = null,
    val consultationFee: BigDecimal = BigDecimal("500.00")
)

data class UpdateAppointmentStatusRequest(
    val status: String
)

@RestController
@RequestMapping("/api/v1/appointments")
class AppointmentsOpdController(
    private val appointmentRepo: AppointmentRepository,
    private val patientRepo: PatientRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private val validStatuses = setOf(
        "SCHEDULED", "CHECKED_IN", "IN_CONSULTATION", "COMPLETED", "CANCELLED", "NO_SHOW"
    )

    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId
            ?: throw IllegalStateException("Active hospital context is required")

    @GetMapping
    @Transactional(readOnly = true)
    fun listByDate(@RequestParam(required = false) date: LocalDate?): List<Appointment> {
        rlsEnforcer.applyCurrentContext()
        val targetDate = date ?: LocalDate.now()
        return appointmentRepo.findAllByHospitalIdAndAppointmentDateOrderByTokenNumberAsc(
            requireHospitalId(), targetDate
        )
    }

    @GetMapping("/queue")
    @Transactional(readOnly = true)
    fun opdLiveQueue(): Map<String, Any> {
        rlsEnforcer.applyCurrentContext()
        val today = LocalDate.now()
        val all = appointmentRepo.findAllByHospitalIdAndAppointmentDateOrderByTokenNumberAsc(
            requireHospitalId(), today
        )
        return mapOf(
            "date" to today.toString(),
            "inConsultation" to all.filter { it.status == "IN_CONSULTATION" },
            "waiting" to all.filter { it.status == "CHECKED_IN" || it.status == "SCHEDULED" },
            "completedCount" to all.count { it.status == "COMPLETED" },
            "totalToday" to all.size
        )
    }

    @PostMapping
    @Transactional
    fun bookAppointment(@Valid @RequestBody req: BookAppointmentRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        // Ensure patient belongs to the caller's hospital tenant
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(mapOf("error" to "Patient not found in active hospital"))

        val nextToken = appointmentRepo.countByHospitalIdAndAppointmentDate(hospitalId, req.appointmentDate).toInt() + 1
        val saved = appointmentRepo.save(
            Appointment(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                patientId = req.patientId,
                doctorId = req.doctorId ?: ctx.userId,
                departmentId = req.departmentId,
                appointmentDate = req.appointmentDate,
                slotTime = req.slotTime,
                tokenNumber = nextToken,
                isWalkIn = req.isWalkIn,
                status = if (req.isWalkIn) "CHECKED_IN" else "SCHEDULED",
                chiefComplaint = req.chiefComplaint?.trim(),
                consultationFee = req.consultationFee
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @PatchMapping("/{id}/status")
    @Transactional
    fun updateStatus(
        @PathVariable id: UUID,
        @RequestBody req: UpdateAppointmentStatusRequest
    ): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val status = req.status.uppercase()
        if (status !in validStatuses) {
            return ResponseEntity.badRequest().body(mapOf("error" to "Invalid appointment status: $status"))
        }
        val appt = appointmentRepo.findByIdAndHospitalId(id, requireHospitalId())
            ?: return ResponseEntity.notFound().build()
        appt.status = status
        return ResponseEntity.ok(appointmentRepo.save(appt))
    }
}
