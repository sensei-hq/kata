import SwiftUI

public enum KataConfig {
    public static let pwaURL = URL(string: "https://kata.sensei-hq.com")!
    public static let daemonBaseURL = URL(string: "http://kata.local:4317")!
}

/// Root: profile gate first (shared TV), then the shell tabs.
public struct KataAppRoot: View {
    @State private var profile: String?

    public init() {}

    public var body: some View {
        if let profile {
            KataShellView(profile: profile, onSwitch: { self.profile = nil })
        } else {
            ProfilePickerView { picked in
                self.profile = picked
            }
        }
    }
}

public struct KataShellView: View {
    public let profile: String
    public let onSwitch: () -> Void

    public init(profile: String, onSwitch: @escaping () -> Void) {
        self.profile = profile
        self.onSwitch = onSwitch
    }

    public var body: some View {
        TabView {
            TodayPreviewView(profile: profile)
                .tabItem { Label("Today", systemImage: "house") }
            WebShellView(url: KataConfig.pwaURL)
                .tabItem { Label("Full app", systemImage: "tv") }
            ProfileTabView(profile: profile, onSwitch: onSwitch)
                .tabItem { Label("Profile", systemImage: "person") }
        }
    }
}

public struct ProfileTabView: View {
    public let profile: String
    public let onSwitch: () -> Void

    public init(profile: String, onSwitch: @escaping () -> Void) {
        self.profile = profile
        self.onSwitch = onSwitch
    }

    public var body: some View {
        VStack(spacing: 24) {
            Text(profile)
                .font(.largeTitle)
            Button("Switch profile", action: onSwitch)
        }
        .padding()
    }
}
