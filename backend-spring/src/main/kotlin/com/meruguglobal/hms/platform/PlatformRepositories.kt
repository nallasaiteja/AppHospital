package com.meruguglobal.hms.platform

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface SubscriptionPlanRepository : JpaRepository<SubscriptionPlan, UUID> {
    fun findAllByIsActiveTrueOrderByPriceAmountAsc(): List<SubscriptionPlan>
    fun findByCode(code: String): SubscriptionPlan?
}

interface HospitalRepository : JpaRepository<Hospital, UUID> {
    fun findByHospitalCode(hospitalCode: String): Hospital?
    fun countByStatus(status: String): Long
}

interface HospitalBranchRepository : JpaRepository<HospitalBranch, UUID> {
    fun findAllByHospitalIdAndIsActiveTrue(hospitalId: UUID): List<HospitalBranch>
}

interface PlatformUserRepository : JpaRepository<PlatformUser, UUID> {
    fun findByEmailIgnoreCase(email: String): PlatformUser?
}

interface HospitalMembershipRepository : JpaRepository<HospitalMembership, UUID> {
    fun findAllByUserIdAndMembershipStatus(userId: UUID, status: String = "ACTIVE"): List<HospitalMembership>
    fun findByUserIdAndHospitalIdAndMembershipStatus(userId: UUID, hospitalId: UUID, status: String = "ACTIVE"): HospitalMembership?
}

interface DemoRequestRepository : JpaRepository<DemoRequest, UUID> {
    fun findAllByOrderByCreatedAtDesc(): List<DemoRequest>
    fun countByStatus(status: String): Long
}
