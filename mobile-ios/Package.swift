// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "MeruguHMSiOS",
    platforms: [.iOS(.v17)],
    products: [
        .library(name: "MeruguHMSiOS", targets: ["MeruguHMSiOS"])
    ],
    targets: [
        .target(name: "MeruguHMSiOS", path: "Sources")
    ]
)
