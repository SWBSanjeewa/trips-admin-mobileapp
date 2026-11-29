## Reason for upgrade
EAS build cannot be performed for android due to follwing error

Execution failed for task ':expo-modules-core:prepareBoost'.
> Could not read /home/expo/workingdir/build/node_modules/expo-modules-core/android/build/downloads/boost_1_76_0.tar.gz.
   > Not in GZIP format

expo-modules-core try downloading  https://boostorg.jfrog.io/artifactory/main/release/1.76.0/source/boost_1_76_0.tar.gz 
but it is blocked by jfrog.
Expo 50 uses the boost jar from react-native

More info
https://github.com/facebook/react-native/issues/42180

## Expo 50
iOS XCode       14.3.1 (MacOS  13.5.2) can be used
android         java17

Installing java17
===
Nodejs was got corrupted after using brew command to upgrade java to 17 (Dont use brew command)

% curl -s "https://get.sdkman.io" | bash
% sdk list java 
% sdk install java 17.0.4.1-tem
% mv /Users/YOUR_USERNAME_HERE/.sdkman/candidates/java/17.0.4.1-tem /Library/Java/JavaVirtualMachines
%export JAVA_HOME=/Library/Java/JavaVirtualMachines/17.0.4.1-tem


https://stackoverflow.com/questions/69875335/macos-how-to-install-java-17


Install node 18
===

Use nvm to install node versions
% nvm install 18
% nvm list
% nvm use v18.18.2

### Referances

https://expo.dev/changelog/2024/01-18-sdk-50


React Native Maps Installation
===

ios/RoutesPulse/AppDelegate.swift

import ReactAppDependencyProvider
+ import GoogleMaps

public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
 +   GMSServices.provideAPIKey("GOOGLE_MAPS_API_KEY")

Run
cd ios && pod install

npm run ios


Dependencies
===

Node should be 18.x.x