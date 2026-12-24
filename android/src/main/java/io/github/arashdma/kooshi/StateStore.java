package io.github.arashdma.kooshi;

import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/** Keeps the app's data in one JSON file that only this app can read, plus a copy per day. */
final class StateStore {
    private static final int BACKUPS_TO_KEEP = 7;
    private final File folder;
    private final File file;

    StateStore(File folder) {
        this.folder = folder;
        this.file = new File(folder, "state.json");
    }

    void prepare() {
        // Always the Gregorian date and Latin digits, whatever the phone is set to.
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        File backup = new File(folder, "state-" + today + ".json");
        try {
            if (file.exists() && !backup.exists()) Files.copy(file.toPath(), backup.toPath());
        } catch (IOException ignored) {
            // The data itself is untouched, and there are older copies.
        }
        File[] copies = folder.listFiles((dir, name) -> name.startsWith("state-"));
        if (copies == null) return;
        Arrays.sort(copies);
        for (int i = 0; i < copies.length - BACKUPS_TO_KEEP; i++) copies[i].delete();
    }

    /** The saved JSON, or an empty text when there is none or it is damaged beyond parsing. */
    synchronized String load() {
        try {
            String json = new String(new AtomicFile(file).readFully(), StandardCharsets.UTF_8);
            return isJsonObject(json) ? json : "";
        } catch (IOException missing) {
            return "";
        }
    }

    /** The old file stays until the new one is complete. */
    synchronized void save(String json) throws IOException {
        AtomicFile target = new AtomicFile(file);
        FileOutputStream stream = target.startWrite();
        try {
            stream.write(json.getBytes(StandardCharsets.UTF_8));
            target.finishWrite(stream);
        } catch (IOException error) {
            target.failWrite(stream);
            throw error;
        }
    }

    static boolean isJsonObject(String json) {
        try {
            new JSONObject(json);
            return true;
        } catch (JSONException error) {
            return false;
        }
    }
}
