package com.qurandrive.car

import android.os.Handler
import android.os.Looper
import android.support.v4.media.MediaBrowserCompat.MediaItem
import androidx.media.MediaBrowserServiceCompat.Result

/**
 * Hands Android Auto requests to JavaScript and the answers back. The car can ask for content before
 * the JS bundle has loaded, so requests wait here until JS calls `ready()`. Main thread only.
 */
object CarMediaBridge {
    sealed interface Request {
        data class LoadChildren(val requestId: Int, val parentId: String) : Request
        data class PlayMediaId(val mediaId: String) : Request
        data class PlaySearch(val query: String) : Request
    }

    private const val TIMEOUT_MS = 30_000L

    private val main = Handler(Looper.getMainLooper())
    private val results = HashMap<Int, Result<MutableList<MediaItem>>>()
    private val waiting = ArrayDeque<Request>()
    private var nextId = 1

    var service: CarMediaService? = null

    /** Set by the native module while JS is listening. */
    var receiver: ((Request) -> Unit)? = null
        set(value) {
            field = value
            while (value != null && waiting.isNotEmpty()) value(waiting.removeFirst())
        }

    fun send(request: Request) {
        receiver?.invoke(request) ?: waiting.addLast(request)
    }

    fun loadChildren(parentId: String, result: Result<MutableList<MediaItem>>) {
        val id = nextId++
        results[id] = result
        send(Request.LoadChildren(id, parentId))
        // Never leave the car display spinning forever.
        main.postDelayed({ resolve(id, null) }, TIMEOUT_MS)
    }

    fun resolve(requestId: Int, items: MutableList<MediaItem>?) {
        results.remove(requestId)?.sendResult(items)
    }
}
