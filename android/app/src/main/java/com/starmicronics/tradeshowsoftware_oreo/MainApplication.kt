package com.starmicronics.tradeshowsoftware_oreo

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.starmicronics.tradeshowsoftware_oreo.scale.ScalePackage
import com.starmicronics.tradeshowsoftware_oreo.scanner.ScannerPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // v2: StarMgsIO scale bridge (app-local module, not autolinked).
          add(ScalePackage())
          // v2.1: StarSCAN barcode scanner bridge (app-local module, not autolinked).
          add(ScannerPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
