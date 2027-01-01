import Capacitor
import Foundation

#if canImport(HealthKit)
import HealthKit
#endif

/// KataNative iOS plugin (companion T3).
/// Drop into the generated Capacitor project (App/App/) and register
/// in AppDelegate. TODO(T3): HealthKit workout/weight queries,
/// camera capture via @capacitor/camera, BLE scale profile.
@objc(KataNativePlugin)
public class KataNativePlugin: CAPPlugin {
    @objc func healthSync(_ call: CAPPluginCall) {
        #if canImport(HealthKit)
        let store = HKHealthStore()
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["status": "unavailable", "workouts": 0])
            return
        }
        _ = store
        #endif
        call.resolve(["status": "unavailable", "workouts": 0])
    }

    @objc func captureFoodPhoto(_ call: CAPPluginCall) {
        // TODO(T3): present camera, return JPEG data URL for diet log.
        call.resolve([:])
    }

    @objc func readScaleWeight(_ call: CAPPluginCall) {
        // TODO(T4): BLE smart-scale profile read.
        call.resolve([:])
    }
}
