package com.zapisito.brzo

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Vidžet i prečice dolaze ovde, a odavde se otvara aplikacija sa vremenom dodira.
 * Bez vremena bi povratak u aplikaciju iz spiska nedavnih ponovo uključio snimanje.
 */
class SnimiActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val vrsta = intent?.data?.host ?: "beleska"
    packageManager.getLaunchIntentForPackage(packageName)?.component?.let { aplikacija ->
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("zapisito://snimi/$vrsta?t=${System.currentTimeMillis()}"))
          .setComponent(aplikacija)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
    finish()
  }
}
