package com.meruguglobal.hms.diagnostics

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
import java.time.OffsetDateTime
import java.time.Year
import java.util.UUID

@Entity
@Table(name = "lab_tests_catalog")
class LabTestCatalog(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "test_code", nullable = false) val testCode: String = "",
    @Column(name = "test_name", nullable = false) val testName: String = "",
    @Column(nullable = false) val category: String = "BIOCHEMISTRY",
    @Column(name = "sample_type", nullable = false) val sampleType: String = "BLOOD",
    @Column(name = "reference_range") val referenceRange: String? = null,
    @Column(nullable = false) val price: BigDecimal = BigDecimal("350.00"),
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "lab_orders")
class LabOrder(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "order_number", nullable = false) val orderNumber: String = "",
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "ordered_by_id", nullable = false) val orderedById: UUID = UUID.randomUUID(),
    @Column(name = "test_id", nullable = false) val testId: UUID = UUID.randomUUID(),
    @Column(name = "sample_barcode") var sampleBarcode: String? = null,
    @Column(nullable = false) var status: String = "ORDERED",
    @Column(name = "result_value") var resultValue: String? = null,
    @Column(name = "result_notes") var resultNotes: String? = null,
    @Column(name = "is_critical", nullable = false) var isCritical: Boolean = false,
    @Column(name = "verified_by_id") var verifiedById: UUID? = null,
    @Column(name = "verified_at") var verifiedAt: OffsetDateTime? = null,
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "radiology_orders")
class RadiologyOrder(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "order_number", nullable = false) val orderNumber: String = "",
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "ordered_by_id", nullable = false) val orderedById: UUID = UUID.randomUUID(),
    @Column(nullable = false) val modality: String = "XRAY",
    @Column(name = "study_name", nullable = false) val studyName: String = "",
    @Column(nullable = false) var status: String = "ORDERED",
    var findings: String? = null,
    var impression: String? = null,
    @Column(name = "reported_by_id") var reportedById: UUID? = null,
    @Column(name = "reported_at") var reportedAt: OffsetDateTime? = null,
    @Column(nullable = false) val price: BigDecimal = BigDecimal("800.00"),
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

interface LabTestCatalogRepository : JpaRepository<LabTestCatalog, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByTestNameAsc(hospitalId: UUID): List<LabTestCatalog>
}

interface LabOrderRepository : JpaRepository<LabOrder, UUID> {
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<LabOrder>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): LabOrder?
    fun countByHospitalId(hospitalId: UUID): Long
}

interface RadiologyOrderRepository : JpaRepository<RadiologyOrder, UUID> {
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<RadiologyOrder>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): RadiologyOrder?
    fun countByHospitalId(hospitalId: UUID): Long
}

data class CreateLabOrderRequest(val patientId: UUID, val testId: UUID)
data class VerifyLabResultRequest(val resultValue: String, val resultNotes: String? = null, val isCritical: Boolean = false)
data class CreateRadiologyOrderRequest(val patientId: UUID, val modality: String, val studyName: String, val price: BigDecimal = BigDecimal("800.00"))
data class RadiologyReportRequest(val findings: String, val impression: String)

@RestController
@RequestMapping("/api/v1")
class DiagnosticsController(
    private val catalogRepo: LabTestCatalogRepository,
    private val labOrderRepo: LabOrderRepository,
    private val radOrderRepo: RadiologyOrderRepository,
    private val patientRepo: PatientRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId ?: throw IllegalStateException("Active hospital context required")

    @GetMapping("/lab/catalog")
    @Transactional(readOnly = true)
    fun labCatalog(): List<LabTestCatalog> {
        rlsEnforcer.applyCurrentContext()
        return catalogRepo.findAllByHospitalIdAndIsActiveTrueOrderByTestNameAsc(requireHospitalId())
    }

    @GetMapping("/lab/orders")
    @Transactional(readOnly = true)
    fun listLabOrders(): List<LabOrder> {
        rlsEnforcer.applyCurrentContext()
        return labOrderRepo.findAllByHospitalIdOrderByCreatedAtDesc(requireHospitalId())
    }

    @PostMapping("/lab/orders")
    @Transactional
    fun createLabOrder(@RequestBody req: CreateLabOrderRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val seq = labOrderRepo.countByHospitalId(hospitalId) + 1
        val orderNo = "LAB-${Year.now().value}-${seq.toString().padStart(5, '0')}"
        val barcode = "SMP-${System.currentTimeMillis().toString().takeLast(7)}"

        val saved = labOrderRepo.save(
            LabOrder(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                orderNumber = orderNo,
                patientId = req.patientId,
                orderedById = ctx.userId,
                testId = req.testId,
                sampleBarcode = barcode
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @PostMapping("/lab/orders/{id}/result")
    @Transactional
    fun verifyLabResult(@PathVariable id: UUID, @RequestBody req: VerifyLabResultRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val order = labOrderRepo.findByIdAndHospitalId(id, requireHospitalId())
            ?: return ResponseEntity.notFound().build()
        order.resultValue = req.resultValue.trim()
        order.resultNotes = req.resultNotes?.trim()
        order.isCritical = req.isCritical
        order.status = "VERIFIED"
        order.verifiedById = ctx.userId
        order.verifiedAt = OffsetDateTime.now()
        return ResponseEntity.ok(labOrderRepo.save(order))
    }

    @GetMapping("/radiology/orders")
    @Transactional(readOnly = true)
    fun listRadiologyOrders(): List<RadiologyOrder> {
        rlsEnforcer.applyCurrentContext()
        return radOrderRepo.findAllByHospitalIdOrderByCreatedAtDesc(requireHospitalId())
    }

    @PostMapping("/radiology/orders")
    @Transactional
    fun createRadiologyOrder(@RequestBody req: CreateRadiologyOrderRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val seq = radOrderRepo.countByHospitalId(hospitalId) + 1
        val orderNo = "RAD-${Year.now().value}-${seq.toString().padStart(5, '0')}"
        val saved = radOrderRepo.save(
            RadiologyOrder(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                orderNumber = orderNo,
                patientId = req.patientId,
                orderedById = ctx.userId,
                modality = req.modality.uppercase(),
                studyName = req.studyName.trim(),
                price = req.price
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @PostMapping("/radiology/orders/{id}/report")
    @Transactional
    fun submitRadiologyReport(@PathVariable id: UUID, @RequestBody req: RadiologyReportRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val order = radOrderRepo.findByIdAndHospitalId(id, requireHospitalId())
            ?: return ResponseEntity.notFound().build()
        order.findings = req.findings.trim()
        order.impression = req.impression.trim()
        order.status = "REPORTED"
        order.reportedById = ctx.userId
        order.reportedAt = OffsetDateTime.now()
        return ResponseEntity.ok(radOrderRepo.save(order))
    }
}
