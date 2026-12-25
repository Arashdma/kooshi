package io.github.arashdma.kooshi;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;

/**
 * Keeps Kooshi closed until the phone itself has seen the finger, face or code of its owner. Android
 * asks for it on a screen of its own, so Kooshi needs no permission and never sees the answer.
 */
final class AppLock {
    private static final String IS_ON = "isOn";

    private final Activity activity;
    private final View content;
    private final FrameLayout root;
    private final View cover;
    private final SharedPreferences settings;
    private final int unlock;
    private final int change;
    private final long staysOpen;
    private boolean isOpen;
    private boolean isAsking;
    private boolean wanted;
    private long leftAt;

    AppLock(Activity activity, View content, int unlock, int change, long staysOpen) {
        this.activity = activity;
        this.content = content;
        this.unlock = unlock;
        this.change = change;
        this.staysOpen = staysOpen;
        settings = activity.getSharedPreferences("lock", Context.MODE_PRIVATE);
        isOpen = !isOn();
        cover = makeCover();
        root = new FrameLayout(activity);
        root.addView(content);
        root.addView(cover);
        show();
    }

    View view() {
        return root;
    }

    boolean isOn() {
        return settings.getBoolean(IS_ON, false);
    }

    boolean isClosed() {
        return !isOpen;
    }

    void onStart() {
        if (isAsking) return;
        if (isOn() && leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > staysOpen) isOpen = false;
        show();
        if (!isOpen) ask(unlock);
    }

    void onStop() {
        if (!isAsking && isOpen) leftAt = SystemClock.elapsedRealtime();
    }

    void onAnswer(boolean isOwner) {
        isAsking = false;
        isOpen = isOwner || !isOn();
        leftAt = 0;
        show();
    }

    /** False when the phone has no lock of its own. */
    boolean change(boolean isOn) {
        wanted = isOn;
        return ask(change);
    }

    /** Returns whether the page should be told. */
    boolean onChange(boolean isOwner) {
        isAsking = false;
        if (!isOwner) return false;
        // Written before anything else can happen, or a lock that was just turned on could be lost.
        if (!settings.edit().putBoolean(IS_ON, wanted).commit()) return false;
        isOpen = true;
        show();
        return true;
    }

    @SuppressWarnings("deprecation")
    private boolean ask(int request) {
        KeyguardManager phone = activity.getSystemService(KeyguardManager.class);
        // The newer way needs a permission; this one also takes the finger.
        Intent question = phone.createConfirmDeviceCredentialIntent(activity.getString(R.string.name), null);
        if (question == null) {
            // The owner took the lock off the phone since. There is nothing to ask for any more.
            if (request == unlock) {
                settings.edit().putBoolean(IS_ON, false).apply();
                isOpen = true;
                show();
            }
            return false;
        }
        isAsking = true;
        activity.startActivityForResult(question, request);
        return true;
    }

    private void show() {
        content.setVisibility(isOpen ? View.VISIBLE : View.INVISIBLE);
        cover.setVisibility(isOpen ? View.GONE : View.VISIBLE);
        // The list of recent apps shows a picture of every app.
        if (Build.VERSION.SDK_INT >= 33) activity.setRecentsScreenshotEnabled(!isOn());
        else activity.getWindow().setFlags(isOn() ? WindowManager.LayoutParams.FLAG_SECURE : 0, WindowManager.LayoutParams.FLAG_SECURE);
    }

    private View makeCover() {
        float unit = activity.getResources().getDisplayMetrics().density;
        ImageView icon = new ImageView(activity);
        icon.setImageResource(R.mipmap.icon);
        Button open = new Button(activity);
        open.setText(R.string.unlock);
        open.setTextColor(activity.getColor(R.color.canvas));
        open.setTextSize(17);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(activity.getColor(R.color.amber));
        shape.setCornerRadius(14 * unit);
        open.setBackground(shape);
        open.setStateListAnimator(null);
        open.setOnClickListener((view) -> ask(unlock));
        LinearLayout list = new LinearLayout(activity);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setGravity(Gravity.CENTER);
        list.setBackgroundColor(activity.getColor(R.color.canvas));
        list.setClickable(true);
        // Android would lay a grey veil over the whole screen.
        list.setFocusable(false);
        list.setDefaultFocusHighlightEnabled(false);
        open.setDefaultFocusHighlightEnabled(false);
        list.addView(icon, new LinearLayout.LayoutParams((int) (112 * unit), (int) (112 * unit)));
        LinearLayout.LayoutParams below = new LinearLayout.LayoutParams((int) (160 * unit), (int) (52 * unit));
        below.topMargin = (int) (32 * unit);
        list.addView(open, below);
        return list;
    }
}
