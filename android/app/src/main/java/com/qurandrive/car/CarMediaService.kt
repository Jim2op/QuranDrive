package com.qurandrive.car

import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.session.MediaSessionCompat
import androidx.media.MediaBrowserServiceCompat
import com.doublesymmetry.trackplayer.service.CarSession
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext

/**
 * Entry point for Android Auto. The car host binds to this service, draws the browse tree as native
 * lists and drives playback through the session token. Content comes from JS (src/car), so both car
 * platforms share one API layer.
 */
class CarMediaService : MediaBrowserServiceCompat(), CarSession.Listener {
    private var headlessTask: Pair<ReactContext, Int>? = null

    private val reactInstanceManager
        get() = (application as ReactApplication).reactNativeHost.reactInstanceManager

    private val contextListener = object : ReactInstanceEventListener {
        override fun onReactContextInitialized(context: ReactContext) {
            reactInstanceManager.removeReactInstanceEventListener(this)
            startHeadlessTask(context)
        }
    }

    override fun onCreate() {
        super.onCreate()
        CarMediaBridge.service = this
        // The car's connection completes once the token arrives, after JS has set up the player.
        CarSession.listener = this
        startReact()
    }

    /** The phone UI may never have been opened, so make sure the JS runtime is up. */
    private fun startReact() {
        val context = reactInstanceManager.currentReactContext
        if (context != null) {
            startHeadlessTask(context)
            return
        }
        reactInstanceManager.addReactInstanceEventListener(contextListener)
        if (!reactInstanceManager.hasStartedCreatingInitialContext()) {
            reactInstanceManager.createReactContextInBackground()
        }
    }

    /** A running headless task is also what keeps JS timers alive without an activity. */
    private fun startHeadlessTask(context: ReactContext) {
        val config = HeadlessJsTaskConfig("CarMedia", Arguments.createMap(), 0, true)
        headlessTask = context to HeadlessJsTaskContext.getInstance(context).startTask(config)
    }

    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot {
        // Android asks for a "recent" root to offer resumption in its own media controls.
        val recent = rootHints?.getBoolean(BrowserRoot.EXTRA_RECENT) == true
        val extras = Bundle().apply {
            putInt("android.media.browse.CONTENT_STYLE_BROWSABLE_HINT", CONTENT_STYLE_LIST)
            putInt("android.media.browse.CONTENT_STYLE_PLAYABLE_HINT", CONTENT_STYLE_LIST)
            putBoolean("android.media.browse.SEARCH_SUPPORTED", true)
            if (recent) putBoolean(BrowserRoot.EXTRA_RECENT, true)
        }
        return BrowserRoot(if (recent) "recent" else "root", extras)
    }

    override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaItem>>) {
        result.detach()
        CarMediaBridge.loadChildren(parentId, result)
    }

    override fun onSearch(query: String, extras: Bundle?, result: Result<MutableList<MediaItem>>) {
        result.detach()
        CarMediaBridge.loadChildren("search/$query", result)
    }

    override fun onSessionReady(token: MediaSessionCompat.Token) {
        if (sessionToken == null) sessionToken = token
    }

    override fun onPlayFromMediaId(mediaId: String) =
        CarMediaBridge.send(CarMediaBridge.Request.PlayMediaId(mediaId))

    override fun onPlayFromSearch(query: String) =
        CarMediaBridge.send(CarMediaBridge.Request.PlaySearch(query))

    override fun onDestroy() {
        reactInstanceManager.removeReactInstanceEventListener(contextListener)
        headlessTask?.let { (context, id) ->
            val tasks = HeadlessJsTaskContext.getInstance(context)
            if (tasks.isTaskRunning(id)) tasks.finishTask(id)
        }
        if (CarSession.listener === this) CarSession.listener = null
        if (CarMediaBridge.service === this) CarMediaBridge.service = null
        super.onDestroy()
    }

    private companion object {
        const val CONTENT_STYLE_LIST = 1
    }
}
