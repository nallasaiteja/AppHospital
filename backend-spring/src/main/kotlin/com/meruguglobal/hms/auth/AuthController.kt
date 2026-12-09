package com.meruguglobal.hms.auth

import com.meruguglobal.hms.common.RbacRole
import com.meruguglobal.hms.common.TenantContextHolder
import com.meruguglobal.hms.platform.HospitalMembershipRepository
import com.meruguglobal.hms.platform.PlatformUserRepository
import com.meruguglobal.hms.security.JwtService
import jakarta.validation.Valid
import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotBlank
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import java.util.UUID

data class LoginRequest(
    @field:Email @field:NotBlank val email: String,
    @field:NotBlank val password: String
)

data class SwitchHospitalRequest(
    val hospitalId: UUID
)

data class MembershipDto(
    val id: UUID,
    val hospitalId: UUID,
    val hospitalName: String,
    val hospitalCode: String,
    val branchId: UUID?,
    val role: String,
    val roleDisplay: String,
    val isPrimary: Boolean
)

data class AuthResponse(
    val accessToken: String,
    val userId: UUID,
    val email: String,
    val fullName: String,
    val isPlatformSuperAdmin: Boolean,
    val activeHospitalId: UUID?,
    val activeRole: String,
    val requiresHospitalSelection: Boolean,
    val memberships: List<MembershipDto>
)

@RestController
@RequestMapping("/api/v1/auth")
class AuthController(
    private val userRepo: PlatformUserRepository,
    private val membershipRepo: HospitalMembershipRepository,
    private val passwordEncoder: PasswordEncoder,
    private val jwtService: JwtService
) {
    @PostMapping("/login")
    @Transactional(readOnly = true)
    fun login(@Valid @RequestBody req: LoginRequest): ResponseEntity<Any> {
        val user = userRepo.findByEmailIgnoreCase(req.email.trim())
            ?: return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(mapOf("error" to "Invalid email or password"))

        if (!user.isActive || !passwordEncoder.matches(req.password, user.passwordHash)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(mapOf("error" to "Invalid email or password"))
        }

        val memberships = membershipRepo.findAllByUserIdAndMembershipStatus(user.id)
        val membershipDtos = memberships.mapNotNull { m ->
            val h = m.hospital ?: return@mapNotNull null
            MembershipDto(
                id = m.id,
                hospitalId = h.id,
                hospitalName = h.hospitalName,
                hospitalCode = h.hospitalCode,
                branchId = m.branchId,
                role = m.role.name,
                roleDisplay = m.role.displayName,
                isPrimary = m.isPrimary
            )
        }

        val primary = memberships.firstOrNull { it.isPrimary } ?: memberships.firstOrNull()
        val activeHospitalId = if (user.isPlatformSuperAdmin) null else primary?.hospital?.id
        val activeRole = if (user.isPlatformSuperAdmin) RbacRole.PLATFORM_SUPER_ADMIN else (primary?.role ?: RbacRole.PATIENT)

        val token = jwtService.generateToken(
            userId = user.id,
            email = user.email,
            hospitalId = activeHospitalId,
            branchId = primary?.branchId,
            role = activeRole,
            isPlatformAdmin = user.isPlatformSuperAdmin
        )

        return ResponseEntity.ok(
            AuthResponse(
                accessToken = token,
                userId = user.id,
                email = user.email,
                fullName = "${user.firstName} ${user.lastName}".trim(),
                isPlatformSuperAdmin = user.isPlatformSuperAdmin,
                activeHospitalId = activeHospitalId,
                activeRole = activeRole.name,
                requiresHospitalSelection = !user.isPlatformSuperAdmin && membershipDtos.size > 1,
                memberships = membershipDtos
            )
        )
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    fun me(): ResponseEntity<Any> {
        val ctx = TenantContextHolder.get()
            ?: return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build()
        val user = userRepo.findById(ctx.userId).orElse(null)
            ?: return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build()
        val memberships = membershipRepo.findAllByUserIdAndMembershipStatus(user.id).mapNotNull { m ->
            val h = m.hospital ?: return@mapNotNull null
            MembershipDto(
                id = m.id,
                hospitalId = h.id,
                hospitalName = h.hospitalName,
                hospitalCode = h.hospitalCode,
                branchId = m.branchId,
                role = m.role.name,
                roleDisplay = m.role.displayName,
                isPrimary = m.isPrimary
            )
        }
        return ResponseEntity.ok(
            mapOf(
                "userId" to user.id,
                "email" to user.email,
                "fullName" to "${user.firstName} ${user.lastName}".trim(),
                "isPlatformSuperAdmin" to user.isPlatformSuperAdmin,
                "activeHospitalId" to ctx.hospitalId,
                "activeRole" to ctx.role.name,
                "memberships" to memberships
            )
        )
    }

    @PostMapping("/switch-hospital")
    @Transactional(readOnly = true)
    fun switchHospital(@RequestBody req: SwitchHospitalRequest): ResponseEntity<Any> {
        val ctx = TenantContextHolder.get()
            ?: return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build()
        val user = userRepo.findById(ctx.userId).orElse(null)
            ?: return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build()

        // Never trust a frontend hospital_id without verifying active membership on the server
        val membership = membershipRepo.findByUserIdAndHospitalIdAndMembershipStatus(user.id, req.hospitalId)
            ?: return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(mapOf("error" to "You do not have an active membership in this hospital"))

        val hospital = membership.hospital!!
        if (hospital.status != "ACTIVE") {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(mapOf("error" to "Selected hospital is currently ${hospital.status}"))
        }

        val token = jwtService.generateToken(
            userId = user.id,
            email = user.email,
            hospitalId = hospital.id,
            branchId = membership.branchId,
            role = membership.role,
            isPlatformAdmin = user.isPlatformSuperAdmin
        )

        return ResponseEntity.ok(
            mapOf(
                "accessToken" to token,
                "activeHospitalId" to hospital.id,
                "hospitalName" to hospital.hospitalName,
                "activeRole" to membership.role.name
            )
        )
    }
}
