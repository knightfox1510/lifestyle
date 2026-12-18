package app.hearth.widgets

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import app.hearth.widgets.model.Optimistic
import app.hearth.widgets.sync.Sync
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.UUID

/** A small floating prompt over the home screen: type an item, it appears in the widget at once. */
class AddGroceryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { HearthTheme { Prompt(onDone = { finish() }) } }
    }
}

@Composable
private fun Prompt(onDone: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    fun add() {
        val name = text.trim().take(120)
        if (name.isEmpty()) return
        val id = UUID.randomUUID().toString()
        scope.launch {
            Sync.tap(ctx, "/api/widget/grocery", JSONObject().put("add", name).put("id", id)) { Optimistic.groceryAdded(it, id, name) }
            onDone()
        }
    }

    AlertDialog(
        onDismissRequest = onDone,
        title = { Text("Add to groceries") },
        text = {
            OutlinedTextField(
                value = text, onValueChange = { text = it }, singleLine = true,
                placeholder = { Text("Tomatoes") },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { add() }),
                modifier = Modifier.focusRequester(focus),
            )
        },
        confirmButton = { TextButton(onClick = { add() }, enabled = text.isNotBlank()) { Text("Add") } },
        dismissButton = { TextButton(onClick = onDone) { Text("Cancel") } },
    )
}
