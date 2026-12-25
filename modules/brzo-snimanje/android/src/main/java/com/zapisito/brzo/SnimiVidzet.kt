package com.zapisito.brzo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Dugme „Snimi belešku“ na početnom ekranu telefona. */
class SnimiVidzet : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val namera = Intent(context, SnimiActivity::class.java)
      .setAction(Intent.ACTION_VIEW)
      .setData(Uri.parse("zapisito://beleska"))
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val dodir = PendingIntent.getActivity(context, 0, namera, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val prikaz = RemoteViews(context.packageName, R.layout.brzo_vidzet)
    prikaz.setOnClickPendingIntent(android.R.id.background, dodir)
    manager.updateAppWidget(ids, prikaz)
  }
}
