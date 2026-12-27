package app.hearth.widgets.health

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.hearth.widgets.data.Store

/**
 * What Health Connect shows when someone taps "Read privacy policy" while granting access (required by Health
 * Connect): what Daybeat reads, why, and where it goes.
 */
class HealthRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val host = Store.creds(this)?.host ?: "https://hearth-nine-lake.vercel.app"
        setContent {
            MaterialTheme {
                Surface(Modifier.fillMaxSize()) {
                    Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text("How Daybeat uses Health Connect", style = MaterialTheme.typography.headlineSmall)
                        Text("Daybeat reads daily totals of steps, sleep (and deep sleep), heart rate, resting heart rate, HRV, calories burned and workout minutes that your band's app (such as Zepp) writes to Health Connect.")
                        Text("Every few hours it sends one line per day to your own Daybeat account, where they show on Steps & sleep and feed your body plan. Raw readings stay on your phone. Nothing is written back to Health Connect, and nothing is shared beyond the people you share Steps & sleep with in Daybeat.")
                        Text("You can stop it any time: turn it off in the Daybeat app, or remove Daybeat's access in Health Connect.")
                        Button(onClick = { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("$host/privacy"))) }) { Text("Read the full privacy policy") }
                    }
                }
            }
        }
    }
}
