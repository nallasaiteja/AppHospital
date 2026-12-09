import SwiftUI

struct AuthSession: Codable {
    let accessToken: String
    let fullName: String
    let activeRole: String
}

struct AppointmentRow: Codable, Identifiable {
    let id: String
    let tokenNumber: Int
    let status: String
    let chiefComplaint: String?
}

struct PatientRow: Codable, Identifiable {
    let id: String
    let mrn: String
    let firstName: String
    let lastName: String
    let phone: String
}

@MainActor
final class MeruguStore: ObservableObject {
    private let baseURL = "https://api.meruguglobal.com/api/v1"
    @Published var session: AuthSession?
    @Published var appointments: [AppointmentRow] = []
    @Published var patients: [PatientRow] = []
    @Published var errorMessage: String?

    func login(email: String, password: String) async {
        errorMessage = nil
        guard let url = URL(string: "\(baseURL)/auth/login") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["email": email, "password": password])

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else {
                errorMessage = "Invalid email or password"
                return
            }
            session = try JSONDecoder().decode(AuthSession.self, from: data)
            await refreshClinicalData()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func refreshClinicalData() async {
        guard let token = session?.accessToken else { return }
        if let url = URL(string: "\(baseURL)/appointments") {
            var req = URLRequest(url: url)
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            if let (data, _) = try? await URLSession.shared.data(for: req),
               let decoded = try? JSONDecoder().decode([AppointmentRow].self, from: data) {
                appointments = decoded
            }
        }
        if let url = URL(string: "\(baseURL)/patients") {
            var req = URLRequest(url: url)
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            if let (data, _) = try? await URLSession.shared.data(for: req),
               let decoded = try? JSONDecoder().decode([PatientRow].self, from: data) {
                patients = decoded
            }
        }
    }
}

@main
struct MeruguHMSApp: App {
    @StateObject private var store = MeruguStore()

    var body: some Scene {
        WindowGroup {
            if let session = store.session {
                ClinicalHomeView(store: store, session: session)
            } else {
                StaffLoginView(store: store)
            }
        }
    }
}

struct StaffLoginView: View {
    @ObservedObject var store: MeruguStore
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                Text("Merugu AURA HMS")
                    .font(.title.bold())
                Text("Native Swift + SwiftUI")
                    .font(.caption)
                    .foregroundStyle(.secondary)

                TextField("Official Staff Email", text: $email)
                    .textFieldStyle(.roundedBorder)
                    .textInputAutocapitalization(.never)
                SecureField("Password", text: $password)
                    .textFieldStyle(.roundedBorder)

                if let err = store.errorMessage {
                    Text(err).font(.caption).foregroundStyle(.red)
                }

                Button("Access Staff System") {
                    Task { await store.login(email: email, password: password) }
                }
                .buttonStyle(.borderedProminent)
                .tint(.cyan)
            }
            .padding(24)
        }
    }
}

struct ClinicalHomeView: View {
    @ObservedObject var store: MeruguStore
    let session: AuthSession

    var body: some View {
        TabView {
            NavigationStack {
                List(store.appointments) { item in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Token #\(item.tokenNumber) • \(item.status)").font(.headline)
                        Text(item.chiefComplaint ?? "OPD Consultation").font(.caption).foregroundStyle(.secondary)
                    }
                }
                .navigationTitle("OPD Queue")
                .toolbar {
                    Button("Sign Out") { store.session = nil }
                }
            }
            .tabItem { Label("OPD", systemImage: "calendar") }

            NavigationStack {
                List(store.patients) { pt in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(pt.firstName) \(pt.lastName)").font(.headline)
                        Text("\(pt.mrn) • \(pt.phone)").font(.caption).foregroundStyle(.cyan)
                    }
                }
                .navigationTitle("Patients")
            }
            .tabItem { Label("Patients", systemImage: "person.2") }
        }
    }
}
