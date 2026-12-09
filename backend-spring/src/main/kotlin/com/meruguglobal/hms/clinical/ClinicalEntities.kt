package com.meruguglobal.hms.clinical

import jakarta.persistence.*
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

@Entity
@Table(name = "departments")
class Department(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(nullable = false) var name: String = "",
    @Column(nullable = false) var code: String = "",
    @Column(name = "is_active", nullable = false) var isActive: Boolean = true,
)

@Entity
@Table(name = "patients")
class Patient(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(nullable = false) val mrn: String = "",
    @Column(name = "first_name", nullable = false) var firstName: String = "",
    @Column(name = "last_name", nullable = false) var lastName: String = "",
    @Column(name = "date_of_birth") var dateOfBirth: LocalDate? = null,
    @Column(nullable = false) var gender: String = "OTHER",
    @Column(nullable = false) var phone: String = "",
    var email: String? = null,
    @Column(name = "blood_group") var bloodGroup: String? = null,
    var address: String? = null,
    @Column(name = "emergency_contact_name") var emergencyContactName: String? = null,
    @Column(name = "emergency_contact_phone") var emergencyContactPhone: String? = null,
    var allergies: String? = null,
    @Column(name = "abha_number") var abhaNumber: String? = null,
    @Column(name = "abha_address") var abhaAddress: String? = null,
    @Column(name = "is_active", nullable = false) var isActive: Boolean = true,
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "appointments")
class Appointment(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "doctor_id", nullable = false) val doctorId: UUID = UUID.randomUUID(),
    @Column(name = "department_id") val departmentId: UUID? = null,
    @Column(name = "appointment_date", nullable = false) var appointmentDate: LocalDate = LocalDate.now(),
    @Column(name = "slot_time") var slotTime: String? = null,
    @Column(name = "token_number", nullable = false) var tokenNumber: Int = 1,
    @Column(name = "is_walk_in", nullable = false) var isWalkIn: Boolean = false,
    @Column(nullable = false) var status: String = "SCHEDULED",
    @Column(name = "chief_complaint") var chiefComplaint: String? = null,
    @Column(name = "consultation_fee", nullable = false) var consultationFee: BigDecimal = BigDecimal("500.00"),
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "emr_encounters")
class EmrEncounter(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "appointment_id") val appointmentId: UUID? = null,
    @Column(name = "doctor_id", nullable = false) val doctorId: UUID = UUID.randomUUID(),
    @Column(name = "encounter_type", nullable = false) var encounterType: String = "OPD",
    @Column(name = "chief_complaint") var chiefComplaint: String? = null,
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "vitals_json", columnDefinition = "jsonb", nullable = false)
    var vitalsJson: Map<String, Any?> = emptyMap(),
    @Column(name = "clinical_notes") var clinicalNotes: String? = null,
    @Column(name = "icd10_code") var icd10Code: String? = null,
    var diagnosis: String? = null,
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "prescriptions_json", columnDefinition = "jsonb", nullable = false)
    var prescriptionsJson: List<Map<String, Any?>> = emptyList(),
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "lab_orders_json", columnDefinition = "jsonb", nullable = false)
    var labOrdersJson: List<Map<String, Any?>> = emptyList(),
    @Column(name = "follow_up_date") var followUpDate: LocalDate? = null,
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "wards")
class Ward(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(nullable = false) var name: String = "",
    @Column(name = "ward_type", nullable = false) var wardType: String = "GENERAL",
    var floor: String? = null,
    @Column(name = "daily_rate", nullable = false) var dailyRate: BigDecimal = BigDecimal("1500.00"),
    @Column(name = "is_active", nullable = false) var isActive: Boolean = true,
)

@Entity
@Table(name = "beds")
class Bed(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "ward_id", nullable = false) val wardId: UUID = UUID.randomUUID(),
    @Column(name = "bed_number", nullable = false) val bedNumber: String = "",
    @Column(nullable = false) var status: String = "AVAILABLE",
)

@Entity
@Table(name = "ipd_admissions")
class IpdAdmission(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "admission_number", nullable = false) val admissionNumber: String = "",
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "attending_doctor_id", nullable = false) val attendingDoctorId: UUID = UUID.randomUUID(),
    @Column(name = "ward_id", nullable = false) val wardId: UUID = UUID.randomUUID(),
    @Column(name = "bed_id", nullable = false) val bedId: UUID = UUID.randomUUID(),
    @Column(name = "admission_reason", nullable = false) var admissionReason: String = "",
    @Column(nullable = false) var status: String = "ADMITTED",
    @Column(name = "admitted_at", nullable = false) val admittedAt: OffsetDateTime = OffsetDateTime.now(),
    @Column(name = "discharged_at") var dischargedAt: OffsetDateTime? = null,
    @Column(name = "discharge_summary") var dischargeSummary: String? = null,
)

@Entity
@Table(name = "ot_schedules")
class OtSchedule(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(name = "branch_id") val branchId: UUID? = null,
    @Column(name = "patient_id", nullable = false) val patientId: UUID = UUID.randomUUID(),
    @Column(name = "surgeon_id", nullable = false) val surgeonId: UUID = UUID.randomUUID(),
    @Column(name = "ot_room", nullable = false) var otRoom: String = "OT-1",
    @Column(name = "procedure_name", nullable = false) var procedureName: String = "",
    @Column(name = "anesthesia_type") var anesthesiaType: String? = "GENERAL",
    @Column(name = "scheduled_start", nullable = false) var scheduledStart: OffsetDateTime = OffsetDateTime.now(),
    @Column(name = "scheduled_end", nullable = false) var scheduledEnd: OffsetDateTime = OffsetDateTime.now().plusHours(2),
    @Column(nullable = false) var status: String = "SCHEDULED",
    var notes: String? = null,
)
