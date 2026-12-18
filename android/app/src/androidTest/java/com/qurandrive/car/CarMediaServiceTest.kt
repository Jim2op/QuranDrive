package com.qurandrive.car

import android.content.ComponentName
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.session.MediaControllerCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Plays the part of Android Auto: connects with the phone UI closed, browses, and controls playback.
 * Needs network access. Run with `gradlew connectedReleaseAndroidTest`.
 */
@RunWith(AndroidJUnit4::class)
class CarMediaServiceTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private lateinit var browser: MediaBrowserCompat

    @Test
    fun browsesAndPlaysWithoutThePhoneUi() {
        val connected = ArrayBlockingQueue<String>(1)
        instrumentation.runOnMainSync {
            browser = MediaBrowserCompat(
                context,
                ComponentName(context, CarMediaService::class.java),
                object : MediaBrowserCompat.ConnectionCallback() {
                    override fun onConnected() { connected.offer("connected") }
                    override fun onConnectionFailed() { connected.offer("failed") }
                },
                null,
            )
            browser.connect()
        }
        assertEquals("connected", connected.poll(60, TimeUnit.SECONDS))

        val reciter = children(browser.root).first { it.mediaId!!.startsWith("reciter/") }
        val surahs = children(reciter.mediaId!!)
        assertTrue(surahs.size > 1 && surahs.all { it.isPlayable })

        val controller = MediaControllerCompat(context, browser.sessionToken)
        controller.transportControls.playFromMediaId(surahs[0].mediaId, null)
        waitFor("playing") { controller.state() == PlaybackStateCompat.STATE_PLAYING }
        val firstTitle = controller.title()
        assertTrue(surahs[0].description.title!!.endsWith(firstTitle!!))
        waitFor("progress") { controller.playbackState.position > 0 }

        controller.transportControls.skipToNext()
        waitFor("next surah") { controller.title().let { it != null && it != firstTitle } }
        assertTrue(surahs[1].description.title!!.endsWith(controller.title()!!))
        waitFor("playing again") { controller.state() == PlaybackStateCompat.STATE_PLAYING }

        controller.transportControls.skipToPrevious()
        waitFor("previous surah") { controller.title() == firstTitle }

        controller.transportControls.pause()
        waitFor("paused") { controller.state() == PlaybackStateCompat.STATE_PAUSED }
        controller.transportControls.play()
        waitFor("resumed") { controller.state() == PlaybackStateCompat.STATE_PLAYING }
        controller.transportControls.pause()

        val top = children(browser.root).first()
        assertEquals("resume", top.mediaId)
        assertTrue(top.isPlayable)
        assertNotEquals(0L, controller.playbackState.actions and PlaybackStateCompat.ACTION_PLAY_FROM_SEARCH)
        instrumentation.runOnMainSync { browser.disconnect() }
    }

    private fun MediaControllerCompat.state() = playbackState?.state
    private fun MediaControllerCompat.title() = metadata?.description?.title?.toString()

    private fun children(id: String): List<MediaItem> {
        val loaded = ArrayBlockingQueue<List<MediaItem>>(1)
        val callback = object : MediaBrowserCompat.SubscriptionCallback() {
            override fun onChildrenLoaded(parentId: String, children: MutableList<MediaItem>) {
                loaded.offer(children)
            }
        }
        instrumentation.runOnMainSync { browser.subscribe(id, callback) }
        val items = loaded.poll(45, TimeUnit.SECONDS) ?: throw AssertionError("No answer for $id")
        instrumentation.runOnMainSync { browser.unsubscribe(id, callback) }
        return items
    }

    private fun waitFor(what: String, condition: () -> Boolean) {
        val deadline = System.currentTimeMillis() + 45_000
        while (!condition()) {
            if (System.currentTimeMillis() > deadline) throw AssertionError("Timed out: $what")
            Thread.sleep(200)
        }
    }
}
