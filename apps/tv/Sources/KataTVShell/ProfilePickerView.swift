import SwiftUI

/// TV-first entry: pick a profile (shared device) or add one.
/// Selection maps to the PWA's email-hash user id downstream.
public struct ProfilePickerView: View {
    public let onSelect: (String) -> Void

    public init(onSelect: @escaping (String) -> Void) {
        self.onSelect = onSelect
    }

    private let profiles = ["Jerry", "Shao", "Lin"]

    public var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("Who's training?")
                .font(.largeTitle)
            ForEach(profiles, id: \.self) { name in
                Button { onSelect(name) } label: {
                    HStack {
                        Image(systemName: "person.circle")
                        Text(name)
                        Spacer()
                    }
                    .padding()
                }
                .buttonStyle(.bordered)
            }
            Button { onSelect("New profile") } label: {
                Label("Add profile", systemImage: "plus.circle")
                    .padding()
            }
            .buttonStyle(.bordered)
        }
        .padding(60)
        .frame(maxWidth: 640, alignment: .leading)
    }
}
