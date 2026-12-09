package com.meruguglobal.hms.clinical

import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import java.time.LocalDate
import java.util.UUID

interface DepartmentRepository : JpaRepository<Department, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByNameAsc(hospitalId: UUID): List<Department>
}

interface PatientRepository : JpaRepository<Patient, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByCreatedAtDesc(hospitalId: UUID): List<Patient>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): Patient?
    fun countByHospitalId(hospitalId: UUID): Long

    @Query(
        """
        SELECT p FROM Patient p
        WHERE p.hospitalId = :hospitalId AND p.isActive = true
          AND (LOWER(p.firstName) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(p.lastName) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(p.mrn) LIKE LOWER(CONCAT('%', :q, '%'))
            OR p.phone LIKE CONCAT('%', :q, '%'))
        ORDER BY p.createdAt DESC
        """
    )
    fun searchPatients(hospitalId: UUID, q: String): List<Patient>
}

interface AppointmentRepository : JpaRepository<Appointment, UUID> {
    fun findAllByHospitalIdAndAppointmentDateOrderByTokenNumberAsc(hospitalId: UUID, date: LocalDate): List<Appointment>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): Appointment?
    fun countByHospitalIdAndAppointmentDate(hospitalId: UUID, date: LocalDate): Long
}

interface EmrEncounterRepository : JpaRepository<EmrEncounter, UUID> {
    fun findAllByHospitalIdAndPatientIdOrderByCreatedAtDesc(hospitalId: UUID, patientId: UUID): List<EmrEncounter>
    fun findAllByHospitalIdOrderByCreatedAtDesc(hospitalId: UUID): List<EmrEncounter>
}

interface WardRepository : JpaRepository<Ward, UUID> {
    fun findAllByHospitalIdAndIsActiveTrueOrderByNameAsc(hospitalId: UUID): List<Ward>
}

interface BedRepository : JpaRepository<Bed, UUID> {
    fun findAllByHospitalIdOrderByBedNumberAsc(hospitalId: UUID): List<Bed>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): Bed?
}

interface IpdAdmissionRepository : JpaRepository<IpdAdmission, UUID> {
    fun findAllByHospitalIdOrderByAdmittedAtDesc(hospitalId: UUID): List<IpdAdmission>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): IpdAdmission?
    fun countByHospitalId(hospitalId: UUID): Long
}

interface OtScheduleRepository : JpaRepository<OtSchedule, UUID> {
    fun findAllByHospitalIdOrderByScheduledStartAsc(hospitalId: UUID): List<OtSchedule>
    fun findByIdAndHospitalId(id: UUID, hospitalId: UUID): OtSchedule?
}
