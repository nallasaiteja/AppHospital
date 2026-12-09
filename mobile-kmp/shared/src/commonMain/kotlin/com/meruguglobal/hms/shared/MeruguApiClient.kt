package com.meruguglobal.hms.shared

import io.ktor.client.*
import io.ktor.client.call.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class LoginPayload(val email: String, val password: String)

@Serializable
data class HospitalMembershipDto(
    val id: String,
    val hospitalId: String,
    val hospitalName: String,
    val hospitalCode: String,
    val role: String,
    val roleDisplay: String
)

@Serializable
data class AuthSessionDto(
    val accessToken: String,
    val userId: String,
    val email: String,
    val fullName: String,
    val activeHospitalId: String? = null,
    val activeRole: String,
    val memberships: List<HospitalMembershipDto> = emptyList()
)

@Serializable
data class PatientSummaryDto(
    val id: String,
    val mrn: String,
    val firstName: String,
    val lastName: String,
    val phone: String,
    val abhaNumber: String? = null
)

@Serializable
data class AppointmentItemDto(
    val id: String,
    val patientId: String,
    val tokenNumber: Int,
    val status: String,
    val isWalkIn: Boolean = false,
    val chiefComplaint: String? = null
)

@Serializable
data class OpdKpiSummaryDto(
    val totalConsultations: Int = 0,
    val completedConsultations: Int = 0,
    val completionRatePercent: Double = 0.0,
    val billedRevenue: Double = 0.0,
    val collectedRevenue: Double = 0.0,
    val outstandingBalance: Double = 0.0
)

/**
 * Shared Kotlin Multiplatform (KMP) API Client used by both Android (Compose) and iOS (SwiftUI).
 */
class MeruguApiClient(private val baseUrl: String) {
    private val client = HttpClient {
        install(ContentNegotiation) {
            json(Json { ignoreUnknownKeys = true; isLenient = true })
        }
    }

    var accessToken: String? = null

    suspend fun login(email: String, password: String): AuthSessionDto {
        val session: AuthSessionDto = client.post("$baseUrl/auth/login") {
            contentType(ContentType.Application.Json)
            setBody(LoginPayload(email, password))
        }.body()
        accessToken = session.accessToken
        return session
    }

    suspend fun fetchPatients(): List<PatientSummaryDto> =
        client.get("$baseUrl/patients") {
            accessToken?.let { header(HttpHeaders.Authorization, "Bearer $it") }
        }.body()

    suspend fun fetchTodayAppointments(): List<AppointmentItemDto> =
        client.get("$baseUrl/appointments") {
            accessToken?.let { header(HttpHeaders.Authorization, "Bearer $it") }
        }.body()

    suspend fun fetchOpdAnalytics(): OpdKpiSummaryDto =
        client.get("$baseUrl/analytics/opd-census") {
            accessToken?.let { header(HttpHeaders.Authorization, "Bearer $it") }
        }.body()
}
