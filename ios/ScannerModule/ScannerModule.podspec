# React Native native module wrapping StarSCAN (see src/native/ScannerNativeModule.ts).
#
# StarSCAN.framework 1.0.1 is a static, arm64 DEVICE-ONLY framework (no simulator slice), so it is
# searched and linked only for `iphoneos` builds. On the simulator ScannerModule.swift compiles a stub
# (`#if targetEnvironment(simulator)`) and the JS side uses the mock scanner.
Pod::Spec.new do |s|
  s.name          = 'ScannerModule'
  s.version       = '2.1.0'
  s.summary       = 'React Native bridge for Star StarSCAN Bluetooth barcode scanners.'
  s.homepage      = 'https://www.starmicronics.com'
  s.license       = { :type => 'Proprietary', :text => 'Star Micronics internal' }
  s.author        = 'Star Micronics'
  s.platforms     = { :ios => '15.1' }
  s.source        = { :path => '.' }
  s.source_files  = '*.{swift,m}'
  s.swift_version = '5.9'
  s.frameworks    = 'CoreBluetooth', 'UIKit'
  # Keep the framework in the pod's sandbox so `pod install` copies it; not linked via
  # vendored_frameworks because that would also link it for the simulator.
  s.preserve_paths = 'Frameworks/StarSCAN.framework'

  framework_dir = '"${PODS_TARGET_SRCROOT}/Frameworks"'
  app_framework_dir = '"${PODS_ROOT}/../ScannerModule/Frameworks"'
  # Compression is a system library (libcompression.tbd), not a framework.
  link_flags = '-framework StarSCAN -lz -lcompression -framework CoreBluetooth'

  s.pod_target_xcconfig = {
    'FRAMEWORK_SEARCH_PATHS[sdk=iphoneos*]' => "$(inherited) #{framework_dir}",
  }
  s.user_target_xcconfig = {
    'FRAMEWORK_SEARCH_PATHS[sdk=iphoneos*]' => "$(inherited) #{app_framework_dir}",
    'OTHER_LDFLAGS[sdk=iphoneos*]' => "$(inherited) #{link_flags}",
  }

  install_modules_dependencies(s)
end
