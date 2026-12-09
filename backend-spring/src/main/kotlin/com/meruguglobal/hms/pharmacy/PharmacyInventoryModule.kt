package com.meruguglobal.hms.pharmacy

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
import java.time.Year
import java.util.UUID

@Entity
@Table(name = "pharmacy_items")
class PharmacyItem(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(nullable = false) val sku: String = "",
    @Column(name = "brand_name", nullable = false) val brandName: String = "",
    @Column(name = "generic_name", nullable = false) val genericName: String = "",
    @Column(nullable = false) val formulation: String = "TABLET",
    @Column(name = "reorder_level", nullable = false) val reorderLevel: Int = 50,
    @Column(name = "unit_price", nullable = false) val unitPrice: BigDecimal = BigDecimal("10.00"),
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "pharmacy_batches")
class PharmacyBatch(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "item_id", nullable = false) val itemId: UUID = UUID.randomUUID(),
    @Column(name = "batch_number", nullable = false) val batchNumber: String = "",
    @Column(name = "expiry_date", nullable = false) val expiryDate: LocalDate = LocalDate.now().plusYears(1),
    @Column(name = "quantity_available", nullable = false) var quantityAvailable: Int = 0,
    @Column(name = "purchase_price", nullable = false) val purchasePrice: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) val mrp: BigDecimal = BigDecimal.ZERO,
)

@Entity
@Table(name = "pharmacy_dispenses")
class PharmacyDispense(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "item_id", nullable = false) val itemId: UUID = UUID.randomUUID(),
    @Column(name = "batch_id", nullable = false) val batchId: UUID = UUID.randomUUID(),
    @Column(name = "dispensed_by_id", nullable = false) val dispensedById: UUID = UUID.randomUUID(),
    @Column(nullable = false) val quantity: Int = 1,
    @Column(name = "total_amount", nullable = false) val totalAmount: BigDecimal = BigDecimal.ZERO,
    @Column(name = "dispensed_at", nullable = false) val dispensedAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "vendors")
class Vendor(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "vendor_name", nullable = false) val vendorName: String = "",
    val gstin: String? = null,
    @Column(name = "contact_person") val contactPerson: String? = null,
    val phone: String? = null,
    val email: String? = null,
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "purchase_orders")
class PurchaseOrder(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "po_number", nullable = false) val poNumber: String = "",
    @Column(name = "vendor_id", nullable = false) val vendorId: UUID = UUID.randomUUID(),
    @Column(name = "item_summary", nullable = false) val itemSummary: String = "",
    @Column(name = "total_amount", nullable = false) val totalAmount: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) var status: String = "ORDERED",
    @Column(name = "grn_number") var grnNumber: String? = null,
    @Column(name = "received_at") var receivedAt: OffsetDateTime? = null,
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

interface PharmacyItemRepository : JpaRepository<PharmacyItem, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByBrandNameAsc(hospitalId: UUID): List<PharmacyItem>
}

interface PharmacyBatchRepository : JpaRepository<PharmacyBatch, UUID> {
    fun findAllByHospitalIdOrderByExpiryDateAsc(hospitalId: UUID): List<PharmacyBatch>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): PharmacyBatch?
}

interface PharmacyDispenseRepository : JpaRepository<PharmacyDispense, UUID> {
    fun findAllByHospitalIdOrderByDispensedAtDesc(hospitalId: UUID): List<PharmacyDispense>
}

interface VendorRepository : JpaRepository<Vendor, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByVendorNameAsc(hospitalId: UUID): List<Vendor>
}

interface PurchaseOrderRepository : JpaRepository<PurchaseOrder, UUID> {
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<PurchaseOrder>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): PurchaseOrder?
    fun countByHospitalId(hospitalId: UUID): Long
}

data class DispenseRequest(val patientId: UUID, val batchId: UUID, val quantity: Int)
data class CreatePurchaseOrderRequest(val vendorId: UUID, val itemSummary: String, val totalAmount: BigDecimal)

@RestController
@RequestMapping("/api/v1")
class PharmacyInventoryController(
    private val itemRepo: PharmacyItemRepository,
    private val batchRepo: PharmacyBatchRepository,
    private val dispenseRepo: PharmacyDispenseRepository,
    private val vendorRepo: VendorRepository,
    private val poRepo: PurchaseOrderRepository,
    private val patientRepo: PatientRepository,
    private val rlsEnforcer: PostgresRlsEnforcer
) {
    private fun requireHospitalId(): UUID =
        TenantContextHolder.get()?.hospitalId ?: throw IllegalStateException("Active hospital context required")

    @GetMapping("/pharmacy/items")
    @Transactional(readOnly = true)
    fun listItems(): List<PharmacyItem> {
        rlsEnforcer.applyCurrentContext()
        return itemRepo.findAllByHospitalIdAndIsActiveTrueOrderByBrandNameAsc(requireHospitalId())
    }

    @GetMapping("/pharmacy/batches")
    @Transactional(readOnly = true)
    fun listBatches(): List<PharmacyBatch> {
        rlsEnforcer.applyCurrentContext()
        return batchRepo.findAllByHospitalIdOrderByExpiryDateAsc(requireHospitalId())
    }

    @GetMapping("/pharmacy/dispenses")
    @Transactional(readOnly = true)
    fun listDispenses(): List<PharmacyDispense> {
        rlsEnforcer.applyCurrentContext()
        return dispenseRepo.findAllByHospitalIdOrderByDispensedAtDesc(requireHospitalId())
    }

    @PostMapping("/pharmacy/dispense")
    @Transactional
    fun dispenseMedication(@RequestBody req: DispenseRequest): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()

        if (req.quantity <= 0) {
            return ResponseEntity.badRequest().body(mapOf("error" to "Quantity must be positive"))
        }
        patientRepo.findByIdAndHospitalId(req.patientId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Patient not found"))

        val batch = batchRepo.findByIdAndHospitalId(req.batchId, hospitalId)
            ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mapOf("error" to "Batch not found"))

        if (batch.expiryDate.isBefore(LocalDate.now())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("error" to "Cannot dispense expired batch ${batch.batchNumber}"))
        }
        if (batch.quantityAvailable < req.quantity) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("error" to "Insufficient stock (${batch.quantityAvailable} available)"))
        }

        batch.quantityAvailable -= req.quantity
        batchRepo.save(batch)

        val total = batch.mrp.multiply(BigDecimal(req.quantity))
        val saved = dispenseRepo.save(
            PharmacyDispense(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                patientId = req.patientId,
                itemId = batch.itemId,
                batchId = batch.id,
                dispensedById = ctx.userId,
                quantity = req.quantity,
                totalAmount = total
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @GetMapping("/inventory/vendors")
    @Transactional(readOnly = true)
    fun listVendors(): List<Vendor> {
        rlsEnforcer.applyCurrentContext()
        return vendorRepo.findAllByHospitalIdAndIsActiveTrueOrderByVendorNameAsc(requireHospitalId())
    }

    @GetMapping("/inventory/purchase-orders")
    @Transactional(readOnly = true)
    fun listPurchaseOrders(): List<PurchaseOrder> {
        rlsEnforcer.applyCurrentContext()
        return poRepo.findAllByHospitalIdOrderByCreatedAtDesc(requireHospitalId())
    }

    @PostMapping("/inventory/purchase-orders")
    @Transactional
    fun createPurchaseOrder(@RequestBody req: CreatePurchaseOrderRequest): ResponseEntity<PurchaseOrder> {
        rlsEnforcer.applyCurrentContext()
        val ctx = TenantContextHolder.get()!!
        val hospitalId = requireHospitalId()
        val seq = poRepo.countByHospitalId(hospitalId) + 1
        val poNo = "PO-${Year.now().value}-${seq.toString().padStart(5, '0')}"

        val saved = poRepo.save(
            PurchaseOrder(
                hospitalId = hospitalId,
                branchId = ctx.branchId,
                poNumber = poNo,
                vendorId = req.vendorId,
                itemSummary = req.itemSummary.trim(),
                totalAmount = req.totalAmount
            )
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(saved)
    }

    @PostMapping("/inventory/purchase-orders/{id}/receive")
    @Transactional
    fun receiveGrn(@PathVariable id: UUID): ResponseEntity<Any> {
        rlsEnforcer.applyCurrentContext()
        val po = poRepo.findByIdAndHospitalId(id, requireHospitalId())
            ?: return ResponseEntity.notFound().build()
        po.status = "RECEIVED"
        po.grnNumber = "GRN-${po.poNumber.removePrefix("PO-")}"
        po.receivedAt = OffsetDateTime.now()
        return ResponseEntity.ok(poRepo.save(po))
    }
}
