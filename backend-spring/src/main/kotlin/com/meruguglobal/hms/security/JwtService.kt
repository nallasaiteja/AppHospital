package com.meruguglobal.hms.security

import com.meruguglobal.hms.common.RbacRole
import io.jsonwebtoken.Claims
import io.jsonwebtoken.Jwts
import io.jsonwebtoken.security.Keys
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service
import java.nio.charset.StandardCharsets
import java.util.Date
import java.util.UUID
import javax.crypto.SecretKey

@Service
class JwtService(
    @Value("\${merugu.security.jwt-secret}") private val secret: String,
    @Value("\${merugu.security.jwt-expiration-ms}") private val expirationMs: Long
) {
    private val signingKey: SecretKey by lazy {
        Keys.hmacShaKeyFor(secret.toByteArray(StandardCharsets.UTF_8))
    }

    fun generateToken(
        userId: UUID,
        email: String,
        hospitalId: UUID?,
        branchId: UUID?,
        role: RbacRole,
        isPlatformAdmin: Boolean
    ): String {
        val now = Date()
        val exp = Date(now.time + expirationMs)
        val builder = Jwts.builder()
            .subject(userId.toString())
            .claim("email", email)
            .claim("role", role.name)
            .claim("is_platform_admin", isPlatformAdmin)
            .issuedAt(now)
            .expiration(exp)
        if (hospitalId != null) builder.claim("hospital_id", hospitalId.toString())
        if (branchId != null) builder.claim("branch_id", branchId.toString())
        return builder.signWith(signingKey).compact()
    }

    fun parseClaims(token: String): Claims =
        Jwts.parser()
            .verifyWith(signingKey)
            .build()
            .parseSignedClaims(token)
            .payload
}
