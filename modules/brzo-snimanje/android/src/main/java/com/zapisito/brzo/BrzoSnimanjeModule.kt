package com.zapisito.brzo

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BrzoSnimanjeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BrzoSnimanje")

    // Telefon sam pita korisnika gde da stavi vidžet. Vraća false kad to početni ekran ne podržava.
    AsyncFunction("dodajVidzet") {
      dodajVidzet()
    }
  }

  private fun dodajVidzet(): Boolean {
    val context: Context = appContext.reactContext ?: return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val manager = AppWidgetManager.getInstance(context) ?: return false
    if (!manager.isRequestPinAppWidgetSupported) return false
    return manager.requestPinAppWidget(ComponentName(context, SnimiVidzet::class.java), null, null)
  }
}
