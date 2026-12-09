package com.meruguglobal.hms.platform

import com.meruguglobal.hms.common.RbacRole
import jakarta.persistence.*
import java.math.BigDecimal
import java.time.OffsetDateTime
import java.util.UUID

@Entity
@Table(name = "subscription_plans")
class SubscriptionPlan(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "product_code", nullable = false) val productCode: String = "HMIS",
    @Column(nullable = false, unique = true) val code: String = "",
    @Column(nullable = false) val tier: String = "BASIC",
    @Column(nullable = false) val name: String = "",
    val description: String? = null,
    @Column(name = "price_amount", nullable = false) val priceAmount: BigDecimal = BigDecimal.ZERO,
    @Column(nullable = false) val currency: String = "INR",
    @Column(name = "billing_cycle", nullable = false) val billingCycle: String = "MONTHLY",
    @Column(name = "max_branches", nullable = false) val maxBranches: Int = 1,
    @Column(name = "max_users", nullable = false) val maxUsers: Int = 15,
    @Column(name = "max_beds", nullable = false) val maxBeds: Int = 25,
    @Column(name = "grace_period_days", nullable = false) val gracePeriodDays: Int = 7,
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "hospitals")
class Hospital(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_name", nullable = false) var hospitalName: String = "",
    @Column(name = "hospital_code", nullable = false, unique = true) var hospitalCode: String = "",
    @Column(name = "registration_number", unique = true) var registrationNumber: String? = null,
    @Column(name = "hospital_type", nullable = false) var hospitalType: String = "MULTI_SPECIALTY",
    @Column(nullable = false) var email: String = "",
    @Column(nullable = false) var phone: String = "",
    var address: String? = null,
    var city: String? = null,
    var state: String? = null,
    @Column(nullable = false) var country: String = "India",
    @Column(name = "logo_url") var logoUrl: String? = null,
    @Column(nullable = false) var timezone: String = "Asia/Kolkata",
    @Column(nullable = false) var currency: String = "INR",
    @Column(nullable = false) var status: String = "ACTIVE",
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subscription_plan_id")
    var subscriptionPlan: SubscriptionPlan? = null,
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)

@Entity
@Table(name = "hospital_branches")
class HospitalBranch(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "hospital_id", nullable = false) val hospitalId: UUID = UUID.randomUUID(),
    @Column(nullable = false) val name: String = "",
    @Column(nullable = false) val code: String = "",
    val city: String? = null,
    val state: String? = null,
    val phone: String? = null,
    @Column(name = "is_main_branch", nullable = false) val isMainBranch: Boolean = false,
    @Column(name = "is_active", nullable = false) val isActive: Boolean = true,
)

@Entity
@Table(name = "users")
class PlatformUser(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(nullable = false, unique = true) val email: String = "",
    @Column(name = "password_hash", nullable = false) var passwordHash: String = "",
    @Column(name = "first_name", nullable = false) var firstName: String = "",
    @Column(name = "last_name", nullable = false) var lastName: String = "",
    var phone: String? = null,
    @Column(name = "is_platform_super_admin", nullable = false) var isPlatformSuperAdmin: Boolean = false,
    @Column(name = "is_active", nullable = false) var isActive: Boolean = true,
)

@Entity
@Table(name = "hospital_memberships")
class HospitalMembership(
    @Id val id: UUID = UUID.randomUUID(),
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "hospital_id", nullable = false)
    val hospital: Hospital? = null,
    @Column(name = "branch_id") val branchId: UUID? = null,
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    val user: PlatformUser? = null,
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    val role: RbacRole = RbacRole.DOCTOR,
    @Column(name = "employee_id") val employeeId: String? = null,
    @Column(name = "membership_status", nullable = false) var membershipStatus: String = "ACTIVE",
    @Column(name = "is_primary", nullable = false) val isPrimary: Boolean = false,
)

@Entity
@Table(name = "demo_requests")
class DemoRequest(
    @Id val id: UUID = UUID.randomUUID(),
    @Column(name = "full_name", nullable = false) val fullName: String = "",
    @Column(name = "work_email", nullable = false) val workEmail: String = "",
    @Column(nullable = false) val phone: String = "",
    @Column(name = "hospital_name", nullable = false) val hospitalName: String = "",
    val city: String? = null,
    @Column(name = "bed_count") val bedCount: String? = null,
    @Column(name = "selected_plan") val selectedPlan: String? = null,
    val notes: String? = null,
    @Column(nullable = false) var status: String = "NEW",
    @Column(name = "created_at", nullable = false) val createdAt: OffsetDateTime = OffsetDateTime.now(),
)
