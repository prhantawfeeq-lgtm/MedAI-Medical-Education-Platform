-keep class com.medai.app.data.remote.** { *; }
-keepclassmembers class * {
    @kotlinx.serialization.Serializable *;
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn kotlinx.serialization.**
-dontwarn okhttp3.**
-dontwarn retrofit2.**
