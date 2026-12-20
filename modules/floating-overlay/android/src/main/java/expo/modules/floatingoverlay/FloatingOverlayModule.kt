package expo.modules.floatingoverlay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FloatingOverlayModule : Module() {
  private var receiverRegistered = false

  private val overlayReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        ContractionOverlayService.BROADCAST_TOGGLE -> {
          val action = intent.getStringExtra(ContractionOverlayService.EXTRA_TOGGLE_ACTION) ?: return
          val timestampMs = intent.getLongExtra(ContractionOverlayService.EXTRA_TIMESTAMP_MS, System.currentTimeMillis())
          sendEvent(
            "onOverlayToggle",
            mapOf(
              "action" to action,
              "timestampMs" to timestampMs.toDouble()
            )
          )
        }
        ContractionOverlayService.BROADCAST_DISMISSED -> {
          sendEvent("onOverlayDismissed", emptyMap<String, Any>())
        }
      }
    }
  }

  private fun getAppContext(): Context {
    return appContext.reactContext ?: throw IllegalStateException("React context unavailable")
  }

  private fun ensureReceiverRegistered() {
    if (receiverRegistered) return
    val context = appContext.reactContext ?: return
    val filter = IntentFilter().apply {
      addAction(ContractionOverlayService.BROADCAST_TOGGLE)
      addAction(ContractionOverlayService.BROADCAST_DISMISSED)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(overlayReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      context.registerReceiver(overlayReceiver, filter)
    }
    receiverRegistered = true
  }

  private fun unregisterReceiverSafe() {
    if (!receiverRegistered) return
    try {
      appContext.reactContext?.unregisterReceiver(overlayReceiver)
    } catch (_: Exception) {
    }
    receiverRegistered = false
  }

  override fun definition() = ModuleDefinition {
    Name("FloatingOverlay")

    Events("onOverlayToggle", "onOverlayDismissed")

    OnStartObserving {
      ensureReceiverRegistered()
    }

    OnStopObserving {
      unregisterReceiverSafe()
    }

    OnDestroy {
      unregisterReceiverSafe()
    }

    AsyncFunction("canDrawOverlays") {
      val context = getAppContext()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        Settings.canDrawOverlays(context)
      } else {
        true
      }
    }

    AsyncFunction("requestOverlayPermission") {
      val context = getAppContext()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val intent = Intent(
          Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
          Uri.parse("package:${context.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
    }

    AsyncFunction("startOverlay") { isActive: Boolean, startedAtMs: Double, lastEndedAtMs: Double ->
      val context = getAppContext()
      ensureReceiverRegistered()
      val intent = Intent(context, ContractionOverlayService::class.java).apply {
        action = ContractionOverlayService.ACTION_START
        putExtra(ContractionOverlayService.EXTRA_IS_ACTIVE, isActive)
        putExtra(ContractionOverlayService.EXTRA_STARTED_AT_MS, startedAtMs.toLong())
        putExtra(ContractionOverlayService.EXTRA_LAST_ENDED_AT_MS, lastEndedAtMs.toLong())
      }
      ContextCompat.startForegroundService(context, intent)
    }

    AsyncFunction("updateOverlay") { isActive: Boolean, startedAtMs: Double, lastEndedAtMs: Double ->
      val context = getAppContext()
      val intent = Intent(context, ContractionOverlayService::class.java).apply {
        action = ContractionOverlayService.ACTION_UPDATE
        putExtra(ContractionOverlayService.EXTRA_IS_ACTIVE, isActive)
        putExtra(ContractionOverlayService.EXTRA_STARTED_AT_MS, startedAtMs.toLong())
        putExtra(ContractionOverlayService.EXTRA_LAST_ENDED_AT_MS, lastEndedAtMs.toLong())
      }
      context.startService(intent)
    }

    AsyncFunction("stopOverlay") {
      val context = getAppContext()
      val intent = Intent(context, ContractionOverlayService::class.java)
      context.stopService(intent)
    }

    AsyncFunction("getPendingToggleEvent") {
      val context = getAppContext()
      val prefs = context.getSharedPreferences(ContractionOverlayService.PREFS_NAME, Context.MODE_PRIVATE)
      val pendingAction = prefs.getString(ContractionOverlayService.PREF_PENDING_ACTION, null)
      val pendingTs = prefs.getLong(ContractionOverlayService.PREF_PENDING_TS, 0L)
      if (pendingAction != null && pendingTs > 0L) {
        prefs.edit()
          .remove(ContractionOverlayService.PREF_PENDING_ACTION)
          .remove(ContractionOverlayService.PREF_PENDING_TS)
          .apply()
        mapOf(
          "action" to pendingAction,
          "timestampMs" to pendingTs.toDouble()
        )
      } else {
        null
      }
    }
  }
}
