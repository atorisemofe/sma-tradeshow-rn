# Star Micronics StarMgsIO iOS SDK, vendored from
# https://github.com/star-micronics/StarMgsIO-SDK-iOS-Swift (Ver 1.5.3).
# To update: replace StarMgsIO.xcframework with the new release and bump `s.version`.
Pod::Spec.new do |s|
  s.name                = 'StarMgsIO'
  s.version             = '1.5.3'
  s.summary             = 'Star Micronics StarMgsIO SDK for MG-S / MG-T scales (BLE).'
  s.homepage            = 'https://github.com/star-micronics/StarMgsIO-SDK-iOS-Swift'
  s.license             = { :type => 'Commercial', :text => 'See SoftwareLicenseAgreement_En.pdf' }
  s.author              = 'Star Micronics Co., Ltd.'
  s.platforms           = { :ios => '13.0' }
  s.source              = { :path => '.' }
  s.vendored_frameworks = 'StarMgsIO.xcframework'
  s.frameworks          = 'CoreBluetooth'
end
