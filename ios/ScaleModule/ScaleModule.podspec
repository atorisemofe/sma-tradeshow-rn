# React Native native module wrapping StarMgsIO (see src/native/ScaleNativeModule.ts).
Pod::Spec.new do |s|
  s.name          = 'ScaleModule'
  s.version       = '2.0.0'
  s.summary       = 'React Native bridge for Star MG-S / MG-T scales (StarMgsIO).'
  s.homepage      = 'https://www.starmicronics.com'
  s.license       = { :type => 'Proprietary', :text => 'Star Micronics internal' }
  s.author        = 'Star Micronics'
  s.platforms     = { :ios => '15.1' }
  s.source        = { :path => '.' }
  s.source_files  = '*.{swift,m}'
  s.swift_version = '5.9'
  s.frameworks    = 'CoreBluetooth'
  s.dependency 'StarMgsIO'

  install_modules_dependencies(s)
end
