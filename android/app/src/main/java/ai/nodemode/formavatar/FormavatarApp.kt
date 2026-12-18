package ai.nodemode.formavatar

import android.app.Application

class FormavatarApp : Application() {
    val engine: Engine by lazy { Engine(this) }
}
