package com.senseihq.kata

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/// KataNative Android plugin (companion T3/T4).
/// Drop into the generated Capacitor project (app/src/main/java/…).
/// TODO(T3): Health Connect workout/weight readers; camera via
/// @capacitor/camera. TODO(T4): BLE smart-scale profile.
@CapacitorPlugin(name = "KataNative")
class KataNativePlugin : Plugin() {

    @PluginMethod
    fun healthSync(call: PluginCall) {
        val out = JSObject()
        out.put("status", "unavailable")
        out.put("workouts", 0)
        call.resolve(out)
    }

    @PluginMethod
    fun captureFoodPhoto(call: PluginCall) {
        call.resolve(JSObject())
    }

    @PluginMethod
    fun readScaleWeight(call: PluginCall) {
        call.resolve(JSObject())
    }
}
