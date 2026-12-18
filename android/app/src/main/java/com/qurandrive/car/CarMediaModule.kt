package com.qurandrive.car

import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.MediaDescriptionCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.qurandrive.car.CarMediaBridge.Request

class CarMediaModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    private val receiver: (Request) -> Unit = { request ->
        val body = Arguments.createMap()
        when (request) {
            is Request.LoadChildren -> {
                body.putString("type", "children")
                body.putInt("requestId", request.requestId)
                body.putString("parentId", request.parentId)
            }
            is Request.PlayMediaId -> {
                body.putString("type", "play")
                body.putString("mediaId", request.mediaId)
            }
            is Request.PlaySearch -> {
                body.putString("type", "search")
                body.putString("query", request.query)
            }
        }
        context
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("CarMediaRequest", body)
    }

    override fun getName() = "CarMedia"

    @ReactMethod
    fun ready() = UiThreadUtil.runOnUiThread { CarMediaBridge.receiver = receiver }

    @ReactMethod
    fun resolveChildren(requestId: Double, items: ReadableArray) {
        val mediaItems = (0 until items.size()).mapNotNull { items.getMap(it)?.toMediaItem() }
        UiThreadUtil.runOnUiThread {
            CarMediaBridge.resolve(requestId.toInt(), mediaItems.toMutableList())
        }
    }

    @ReactMethod
    fun notifyChildrenChanged(parentId: String) = UiThreadUtil.runOnUiThread {
        CarMediaBridge.service?.notifyChildrenChanged(parentId)
    }

    // Required by NativeEventEmitter.
    @ReactMethod fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) = Unit

    @ReactMethod fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) = Unit

    override fun invalidate() {
        UiThreadUtil.runOnUiThread {
            if (CarMediaBridge.receiver === receiver) CarMediaBridge.receiver = null
        }
        super.invalidate()
    }

    private fun ReadableMap.toMediaItem(): MediaItem {
        val extras = Bundle()
        optString("group")?.let {
            extras.putString("android.media.browse.CONTENT_STYLE_GROUP_TITLE_HINT", it)
        }
        val description = MediaDescriptionCompat.Builder()
            .setMediaId(getString("id"))
            .setTitle(getString("title"))
            .setSubtitle(optString("subtitle"))
            .setExtras(extras)
            .build()
        val flag = if (getBoolean("playable")) MediaItem.FLAG_PLAYABLE else MediaItem.FLAG_BROWSABLE
        return MediaItem(description, flag)
    }

    private fun ReadableMap.optString(key: String) =
        if (hasKey(key) && !isNull(key)) getString(key) else null
}
