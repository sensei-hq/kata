import SwiftUI

/// Native Today preview: proves the tvOS focus engine on focusable
/// rows. The full Today (cards, timers, logging) runs in the
/// webview "Full app" tab; this stub is replaced by daemon-driven
/// glanceable content in T2.
public struct TodayPreviewView: View {
    public let profile: String

    public init(profile: String) {
        self.profile = profile
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("Today — \(profile)")
                .font(.largeTitle)
            Text("Your planned workouts appear here and in the full app. Pick a workout to start.")
                .font(.body)
            Button("Open full app") {}
                .buttonStyle(.borderedProminent)
            Button("Daily 108") {}
                .buttonStyle(.bordered)
            Button("Les Mills Combat") {}
                .buttonStyle(.bordered)
        }
        .padding(60)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
