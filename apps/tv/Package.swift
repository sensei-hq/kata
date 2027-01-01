// swift-tools-version: 5.9
import PackageDescription

// Kata tvOS wrapper scaffold. The library compiles for macOS/iOS/tvOS
// so `swift build` on the Mac type-checks the tvOS sources; create a
// tvOS App project in Xcode and add Sources/KataTVShell to the target
// for a runnable .app (see README.md).
let package = Package(
    name: "KataTV",
    platforms: [.macOS(.v13), .iOS(.v16), .tvOS(.v16)],
    products: [
        .executable(name: "KataTV", targets: ["KataTVApp"]),
        .library(name: "KataTVShell", targets: ["KataTVShell"])
    ],
    targets: [
        .target(name: "KataTVShell"),
        .executableTarget(name: "KataTVApp", dependencies: ["KataTVShell"])
    ]
)
