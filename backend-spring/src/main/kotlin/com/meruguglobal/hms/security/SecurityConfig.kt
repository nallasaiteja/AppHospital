package com.meruguglobal.hms.security

import com.meruguglobal.hms.common.RbacRole
import com.meruguglobal.hms.common.TenantContextData
import com.meruguglobal.hms.common.TenantContextHolder
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter
import org.springframework.stereotype.Component
import org.springframework.web.cors.CorsConfiguration
import org.springframework.web.cors.CorsConfigurationSource
import org.springframework.web.cors.UrlBasedCorsConfigurationSource
import org.springframework.web.filter.OncePerRequestFilter
import java.util.UUID

@Component
class JwtTenantAuthFilter(private val jwtService: JwtService) : OncePerRequestFilter() {
    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain
    ) {
        try {
            val header = request.getHeader("Authorization")
            if (header != null && header.startsWith("Bearer ")) {
                val token = header.substring(7)
                val claims = jwtService.parseClaims(token)
                val userId = UUID.fromString(claims.subject)
                val role = RbacRole.valueOf(claims["role"] as String)
                val hospitalId = (claims["hospital_id"] as? String)?.let(UUID::fromString)
                val branchId = (claims["branch_id"] as? String)?.let(UUID::fromString)
                val isPlatformAdmin = claims["is_platform_admin"] as? Boolean ?: false

                val ctx = TenantContextData(userId, hospitalId, branchId, role, isPlatformAdmin)
                TenantContextHolder.set(ctx)

                val authorities = mutableListOf(SimpleGrantedAuthority("ROLE_${role.name}"))
                if (isPlatformAdmin) {
                    authorities.add(SimpleGrantedAuthority("ROLE_PLATFORM_SUPER_ADMIN"))
                }
                val auth = UsernamePasswordAuthenticationToken(ctx, null, authorities)
                SecurityContextHolder.getContext().authentication = auth
            }
            filterChain.doFilter(request, response)
        } catch (_: Exception) {
            SecurityContextHolder.clearContext()
            TenantContextHolder.clear()
            filterChain.doFilter(request, response)
        } finally {
            TenantContextHolder.clear()
        }
    }
}

@Configuration
@EnableMethodSecurity
class SecurityConfig(
    private val jwtTenantAuthFilter: JwtTenantAuthFilter,
    @Value("\${merugu.security.cors-allowed-origins}") private val allowedOrigins: String
) {
    @Bean
    fun passwordEncoder(): PasswordEncoder = BCryptPasswordEncoder()

    @Bean
    fun corsConfigurationSource(): CorsConfigurationSource {
        val config = CorsConfiguration()
        config.allowedOrigins = allowedOrigins.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        config.allowedMethods = listOf("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
        config.allowedHeaders = listOf("*")
        config.allowCredentials = true
        val source = UrlBasedCorsConfigurationSource()
        source.registerCorsConfiguration("/**", config)
        return source
    }

    @Bean
    fun securityFilterChain(http: HttpSecurity): SecurityFilterChain =
        http
            .csrf { it.disable() }
            .cors { it.configurationSource(corsConfigurationSource()) }
            .sessionManagement { it.sessionCreationPolicy(SessionCreationPolicy.STATELESS) }
            .authorizeHttpRequests { auth ->
                auth
                    .requestMatchers(
                        "/api/v1/health",
                        "/actuator/health",
                        "/api/v1/openapi.json",
                        "/swagger-ui/**",
                        "/swagger-ui.html",
                        "/api/v1/auth/login",
                        "/api/v1/auth/register-patient",
                        "/api/v1/public/**",
                        "/api/v1/platform/plans",
                        "/api/v1/platform/webhooks/razorpay-subscription"
                    ).permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/v1/platform/demo-requests").permitAll()
                    .anyRequest().authenticated()
            }
            .addFilterBefore(jwtTenantAuthFilter, UsernamePasswordAuthenticationFilter::class.java)
            .build()
}
