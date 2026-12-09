package com.meruguglobal.hms.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.meruguglobal.hms.shared.*
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val apiClient = MeruguApiClient("https://api.meruguglobal.com/api/v1")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = Color(0xFF0891B2),
                    secondary = Color(0xFF2563EB),
                    background = Color(0xFFF8FAFC)
                )
            ) {
                MeruguAndroidApp(apiClient)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MeruguAndroidApp(api: MeruguApiClient) {
    var session by remember { mutableStateOf<AuthSessionDto?>(null) }

    if (session == null) {
        StaffLoginScreen(api) { session = it }
    } else {
        ClinicalHomeScreen(api, session!!) {
            api.accessToken = null
            session = null
        }
    }
}

@Composable
fun StaffLoginScreen(api: MeruguApiClient, onSuccess: (AuthSessionDto) -> Unit) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("Merugu AURA HMS", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF0F172A))
        Text("Native Kotlin + Jetpack Compose", fontSize = 13.sp, color = Color(0xFF64748B))
        Spacer(Modifier.height(24.dp))

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Official Staff Email") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth()
        )
        error?.let {
            Spacer(Modifier.height(10.dp))
            Text(it, color = Color(0xFFBE123C), fontSize = 12.sp)
        }
        Spacer(Modifier.height(20.dp))
        Button(
            onClick = {
                scope.launch {
                    loading = true
                    error = null
                    runCatching { api.login(email.trim(), password) }
                        .onSuccess(onSuccess)
                        .onFailure { error = it.message ?: "Login failed" }
                    loading = false
                }
            },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            Text(if (loading) "Signing In..." else "Access Staff System", fontWeight = FontWeight.Bold)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClinicalHomeScreen(api: MeruguApiClient, session: AuthSessionDto, onLogout: () -> Unit) {
    var tab by remember { mutableIntStateOf(0) }
    var appointments by remember { mutableStateOf<List<AppointmentItemDto>>(emptyList()) }
    var patients by remember { mutableStateOf<List<PatientSummaryDto>>(emptyList()) }
    var kpi by remember { mutableStateOf<OpdKpiSummaryDto?>(null) }

    LaunchedEffect(Unit) {
        runCatching { appointments = api.fetchTodayAppointments() }
        runCatching { patients = api.fetchPatients() }
        runCatching { kpi = api.fetchOpdAnalytics() }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(session.memberships.firstOrNull()?.hospitalName ?: "AURA HMS", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        Text("${session.fullName} • ${session.activeRole}", fontSize = 11.sp, color = Color(0xFF64748B))
                    }
                },
                actions = {
                    TextButton(onClick = onLogout) { Text("Sign Out") }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Text("OPD") }, label = { Text("Queue") })
                NavigationBarItem(selected = tab == 1, onClick = { tab = 1 }, icon = { Text("PT") }, label = { Text("Patients") })
                NavigationBarItem(selected = tab == 2, onClick = { tab = 2 }, icon = { Text("₹") }, label = { Text("Revenue") })
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            when (tab) {
                0 -> items(appointments) { a ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text("Token #${a.tokenNumber} • ${a.status}", fontWeight = FontWeight.Bold)
                            Text(a.chiefComplaint ?: "OPD Consultation", fontSize = 12.sp, color = Color(0xFF475569))
                        }
                    }
                }
                1 -> items(patients) { p ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text("${p.firstName} ${p.lastName}", fontWeight = FontWeight.Bold)
                            Text("${p.mrn} • ${p.phone}", fontSize = 12.sp, color = Color(0xFF0891B2))
                        }
                    }
                }
                else -> item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("OPD Consultation Revenue", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            Text("Consultations: ${kpi?.totalConsultations ?: 0} (${kpi?.completionRatePercent ?: 0.0}% completed)")
                            Text("Billed: ₹${kpi?.billedRevenue ?: 0.0}")
                            Text("Collected: ₹${kpi?.collectedRevenue ?: 0.0}", color = Color(0xFF047857), fontWeight = FontWeight.Bold)
                            Text("Outstanding: ₹${kpi?.outstandingBalance ?: 0.0}", color = Color(0xFFB45309))
                        }
                    }
                }
            }
        }
    }
}
