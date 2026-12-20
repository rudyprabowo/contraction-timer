package expo.modules.floatingoverlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import kotlin.math.abs
import kotlin.math.hypot

class ContractionOverlayService : Service() {

  companion object {
    const val CHANNEL_ID = "contraction_timer_channel"
    const val NOTIFICATION_ID = 4101

    const val ACTION_START = "expo.modules.floatingoverlay.ACTION_START"
    const val ACTION_UPDATE = "expo.modules.floatingoverlay.ACTION_UPDATE"
    const val ACTION_TOGGLE_FROM_NOTIFICATION = "expo.modules.floatingoverlay.ACTION_TOGGLE_NOTIFICATION"
    const val ACTION_STOP_SERVICE = "expo.modules.floatingoverlay.ACTION_STOP_SERVICE"

    const val BROADCAST_TOGGLE = "expo.modules.floatingoverlay.BROADCAST_TOGGLE"
    const val BROADCAST_DISMISSED = "expo.modules.floatingoverlay.BROADCAST_DISMISSED"

    const val EXTRA_IS_ACTIVE = "isActive"
    const val EXTRA_STARTED_AT_MS = "startedAtMs"
    const val EXTRA_LAST_ENDED_AT_MS = "lastEndedAtMs"
    const val EXTRA_TOGGLE_ACTION = "toggleAction"
    const val EXTRA_TIMESTAMP_MS = "timestampMs"

    const val PREFS_NAME = "contraction_overlay_prefs"
    const val PREF_PENDING_ACTION = "pendingAction"
    const val PREF_PENDING_TS = "pendingTs"

    private const val DISMISS_SIZE_DP = 56
    private const val DISMISS_CONTAINER_DP = 84
    private const val DISMISS_BOTTOM_MARGIN_DP = 34
    private const val DISMISS_HIT_RADIUS_DP = 54
  }

  private var windowManager: WindowManager? = null
  private var pillView: LinearLayout? = null
  private var pillParams: WindowManager.LayoutParams? = null
  private var dotView: View? = null
  private var statusLabel: TextView? = null
  private var timerText: TextView? = null
  private var actionBtn: TextView? = null
  private var dismissContainer: FrameLayout? = null
  private var dismissCircle: TextView? = null
  private var wasOverDismiss = false

  private var isActive = false
  private var startedAtMs = 0L
  private var lastEndedAtMs = 0L

  private val handler = Handler(Looper.getMainLooper())
  private val tickRunnable = object : Runnable {
    override fun run() {
      updatePillUI()
      updateNotification()
      handler.postDelayed(this, 1000L)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP_SERVICE -> {
        sendBroadcast(Intent(BROADCAST_DISMISSED).setPackage(packageName))
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_TOGGLE_FROM_NOTIFICATION -> {
        handleUserToggle()
      }
      ACTION_START, ACTION_UPDATE, null -> {
        if (intent != null && intent.hasExtra(EXTRA_IS_ACTIVE)) {
          isActive = intent.getBooleanExtra(EXTRA_IS_ACTIVE, false)
          startedAtMs = intent.getLongExtra(EXTRA_STARTED_AT_MS, 0L)
          lastEndedAtMs = intent.getLongExtra(EXTRA_LAST_ENDED_AT_MS, 0L)
        }
      }
    }

    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    ensureOverlayAttached()
    updatePillUI()

    handler.removeCallbacks(tickRunnable)
    handler.post(tickRunnable)

    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tickRunnable)
    removeDismissTarget()
    pillView?.let {
      try {
        windowManager?.removeView(it)
      } catch (_: Exception) {
      }
    }
    pillView = null
    super.onDestroy()
  }

  private fun dp(value: Int): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics
    ).toInt()
  }

  private fun canDrawOverlay(): Boolean {
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
  }

  private fun handleUserToggle() {
    val now = System.currentTimeMillis()
    val toggleAction: String
    if (isActive) {
      isActive = false
      startedAtMs = 0L
      lastEndedAtMs = now
      toggleAction = "stop"
    } else {
      isActive = true
      startedAtMs = now
      toggleAction = "start"
    }

    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putString(PREF_PENDING_ACTION, toggleAction)
      .putLong(PREF_PENDING_TS, now)
      .apply()

    val broadcast = Intent(BROADCAST_TOGGLE).apply {
      setPackage(packageName)
      putExtra(EXTRA_TOGGLE_ACTION, toggleAction)
      putExtra(EXTRA_TIMESTAMP_MS, now)
    }
    sendBroadcast(broadcast)

    updatePillUI()
    updateNotification()
  }

  private fun openMainApp() {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    if (launchIntent != null) {
      startActivity(launchIntent)
    }
  }

  private fun getDismissTargetCenter(): Pair<Float, Float> {
    val target = dismissCircle
    if (target != null && target.width > 0 && target.height > 0) {
      val loc = IntArray(2)
      target.getLocationOnScreen(loc)
      return Pair(
        loc[0] + target.width / 2f,
        loc[1] + target.height / 2f
      )
    }
    val dm = resources.displayMetrics
    return Pair(
      dm.widthPixels / 2f,
      dm.heightPixels - dp(DISMISS_BOTTOM_MARGIN_DP).toFloat() - dp(DISMISS_CONTAINER_DP / 2).toFloat()
    )
  }

  private fun isPointOverDismiss(rawX: Float, rawY: Float): Boolean {
    val (cx, cy) = getDismissTargetCenter()
    val dist = hypot(rawX - cx, rawY - cy)
    return dist <= dp(DISMISS_HIT_RADIUS_DP).toFloat()
  }

  private fun ensureOverlayAttached() {
    if (pillView != null || !canDrawOverlay()) return

    val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }

    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      layoutType,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      x = dp(16)
      y = dp(180)
    }

    val container = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(14), dp(9), dp(9), dp(9))
      elevation = dp(8).toFloat()
    }

    val dot = View(this).apply {
      val size = dp(9)
      layoutParams = LinearLayout.LayoutParams(size, size).apply {
        marginEnd = dp(9)
      }
    }

    val textCol = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(0, 0, dp(10), 0)
    }

    val status = TextView(this).apply {
      textSize = 9.5f
      typeface = Typeface.DEFAULT_BOLD
      isAllCaps = true
      letterSpacing = 0.08f
    }

    val timer = TextView(this).apply {
      textSize = 15.5f
      setTextColor(Color.parseColor("#F4EFE8"))
      typeface = Typeface.create("monospace", Typeface.NORMAL)
    }

    textCol.addView(status)
    textCol.addView(timer)

    val toggleActionBtn = TextView(this).apply {
      textSize = 12f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(dp(12), dp(6), dp(12), dp(6))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        marginEnd = dp(6)
      }
      setOnClickListener { handleUserToggle() }
    }

    val openBtn = TextView(this).apply {
      text = "↗"
      textSize = 14f
      setTextColor(Color.parseColor("#F4EFE8"))
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#24FFFFFF"))
      }
      val size = dp(28)
      layoutParams = LinearLayout.LayoutParams(size, size)
      setOnClickListener { openMainApp() }
    }

    container.addView(dot)
    container.addView(textCol)
    container.addView(toggleActionBtn)
    container.addView(openBtn)

    var initialX = 0
    var initialY = 0
    var initialTouchX = 0f
    var initialTouchY = 0f
    var isDragging = false

    val dragTouchListener = View.OnTouchListener { _, event ->
      when (event.action) {
        MotionEvent.ACTION_DOWN -> {
          initialX = params.x
          initialY = params.y
          initialTouchX = event.rawX
          initialTouchY = event.rawY
          isDragging = false
          wasOverDismiss = false
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = (event.rawX - initialTouchX).toInt()
          val dy = (event.rawY - initialTouchY).toInt()
          if (abs(dx) > dp(6) || abs(dy) > dp(6)) {
            if (!isDragging) {
              isDragging = true
              showDismissTarget()
            }

            val overNow = isPointOverDismiss(event.rawX, event.rawY)
            if (overNow) {
              val (cx, cy) = getDismissTargetCenter()
              val pillW = container.width.takeIf { it > 0 } ?: dp(140)
              val pillH = container.height.takeIf { it > 0 } ?: dp(48)
              params.x = (cx - pillW / 2f).toInt()
              params.y = (cy - pillH / 2f).toInt()
            } else {
              params.x = initialX + dx
              params.y = initialY + dy
            }

            try {
              windowManager?.updateViewLayout(container, params)
            } catch (_: Exception) {
            }

            if (overNow != wasOverDismiss) {
              wasOverDismiss = overNow
              updateDismissTargetAppearance(overNow)
              if (overNow) {
                container.performHapticFeedback(
                  HapticFeedbackConstants.CLOCK_TICK,
                  HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
                )
              }
            }
          }
          true
        }
        MotionEvent.ACTION_UP -> {
          if (isDragging) {
            val shouldDismiss = isPointOverDismiss(event.rawX, event.rawY) || wasOverDismiss
            wasOverDismiss = false
            removeDismissTarget()
            if (shouldDismiss) {
              sendBroadcast(Intent(BROADCAST_DISMISSED).setPackage(packageName))
              stopSelf()
            }
          } else {
            handleUserToggle()
          }
          true
        }
        MotionEvent.ACTION_CANCEL -> {
          wasOverDismiss = false
          removeDismissTarget()
          true
        }
        else -> false
      }
    }

    container.setOnTouchListener(dragTouchListener)
    textCol.setOnTouchListener(dragTouchListener)

    pillView = container
    pillParams = params
    dotView = dot
    statusLabel = status
    timerText = timer
    actionBtn = toggleActionBtn

    try {
      windowManager?.addView(container, params)
    } catch (_: Exception) {
      pillView = null
    }
  }

  private fun showDismissTarget() {
    if (dismissContainer != null || !canDrawOverlay()) return
    val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }
    val circle = TextView(this).apply {
      text = "×"
      textSize = 24f
      setTextColor(Color.parseColor("#F4EFE8"))
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#D9221F1D"))
        setStroke(dp(2), Color.parseColor("#D96E6E"))
      }
      val size = dp(DISMISS_SIZE_DP)
      layoutParams = FrameLayout.LayoutParams(size, size, Gravity.CENTER)
    }
    // Larger padded container prevents the 1.22x magnetic scale animation from clipping at window bounds.
    val wrapper = FrameLayout(this).apply {
      clipChildren = false
      clipToPadding = false
      addView(circle)
    }
    val params = WindowManager.LayoutParams(
      dp(DISMISS_CONTAINER_DP),
      dp(DISMISS_CONTAINER_DP),
      layoutType,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
      y = dp(DISMISS_BOTTOM_MARGIN_DP)
    }
    try {
      windowManager?.addView(wrapper, params)
      dismissContainer = wrapper
      dismissCircle = circle
    } catch (_: Exception) {
    }
  }

  private fun updateDismissTargetAppearance(over: Boolean) {
    val target = dismissCircle ?: return
    val scale = if (over) 1.22f else 1.0f
    target.animate().scaleX(scale).scaleY(scale).setDuration(120L).start()
    (target.background as? GradientDrawable)?.apply {
      setColor(Color.parseColor(if (over) "#E6D96E6E" else "#D9221F1D"))
      setStroke(dp(2), Color.parseColor(if (over) "#FFF4EFE8" else "#D96E6E"))
    }
  }

  private fun removeDismissTarget() {
    dismissCircle?.animate()?.cancel()
    dismissContainer?.let {
      try {
        windowManager?.removeView(it)
      } catch (_: Exception) {
      }
    }
    dismissCircle = null
    dismissContainer = null
  }

  private fun formatElapsed(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val mins = totalSec / 60L
    val secs = totalSec % 60L
    return String.format("%02d:%02d", mins, secs)
  }

  private fun updatePillUI() {
    val container = pillView ?: return
    val now = System.currentTimeMillis()
    val bgColor = if (isActive) "#F02E1E19" else "#F01A1816"
    val borderColor = if (isActive) "#E07E62" else "#82AD9F"

    container.background = GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      cornerRadius = dp(999).toFloat()
      setColor(Color.parseColor(bgColor))
      setStroke(dp(1), Color.parseColor(borderColor))
    }

    dotView?.background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.parseColor(borderColor))
    }

    if (isActive) {
      statusLabel?.text = "Contraction"
      statusLabel?.setTextColor(Color.parseColor("#E07E62"))
      timerText?.text = if (startedAtMs > 0L) formatElapsed(now - startedAtMs) else "00:00"
      actionBtn?.text = "Stop"
      actionBtn?.setTextColor(Color.parseColor("#121110"))
      actionBtn?.background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(999).toFloat()
        setColor(Color.parseColor("#E07E62"))
      }
    } else {
      val hasRest = lastEndedAtMs > 0L
      statusLabel?.text = if (hasRest) "Relaxing" else "Ready"
      statusLabel?.setTextColor(Color.parseColor("#82AD9F"))
      timerText?.text = if (hasRest) formatElapsed(now - lastEndedAtMs) else "00:00"
      actionBtn?.text = "Start"
      actionBtn?.setTextColor(Color.parseColor("#121110"))
      actionBtn?.background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(999).toFloat()
        setColor(Color.parseColor("#82AD9F"))
      }
    }
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Contraction Timer",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Shows your live contraction timer and quick start/stop controls"
        setShowBadge(false)
      }
      val nm = getSystemService(NotificationManager::class.java)
      nm?.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val now = System.currentTimeMillis()
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)
    val openPending = PendingIntent.getActivity(
      this,
      0,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val toggleIntent = Intent(this, ContractionOverlayService::class.java).apply {
      action = ACTION_TOGGLE_FROM_NOTIFICATION
    }
    val togglePending = PendingIntent.getService(
      this,
      1,
      toggleIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopServiceIntent = Intent(this, ContractionOverlayService::class.java).apply {
      action = ACTION_STOP_SERVICE
    }
    val stopPending = PendingIntent.getService(
      this,
      2,
      stopServiceIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val title = if (isActive) {
      "Recording contraction · ${if (startedAtMs > 0L) formatElapsed(now - startedAtMs) else "00:00"}"
    } else {
      if (lastEndedAtMs > 0L) "Relaxing · ${formatElapsed(now - lastEndedAtMs)}" else "Ready to record contraction"
    }
    val body = if (isActive) "Tap Stop Contraction when wave ends (starts relax timer)." else "Tap Start Contraction when the next wave begins."
    val actionTitle = if (isActive) "Stop Contraction" else "Start Contraction"

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_menu_recent_history)
      .setContentTitle(title)
      .setContentText(body)
      .setContentIntent(openPending)
      .setOngoing(true)
      .setSilent(true)
      .setOnlyAlertOnce(true)
      .addAction(0, actionTitle, togglePending)
      .addAction(0, "Hide Bubble", stopPending)
      .build()
  }

  private fun updateNotification() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    nm.notify(NOTIFICATION_ID, buildNotification())
  }
}
