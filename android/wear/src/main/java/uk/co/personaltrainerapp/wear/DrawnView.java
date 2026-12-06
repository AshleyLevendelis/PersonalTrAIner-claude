package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.graphics.Canvas;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;

/**
 * A SCREEN DRAWN IN THE FACE'S 480 UNITS (C1b and T1): the screen's plain-Java class lays it out and paints it to a
 * WatchPen, and says what a tap at a point hits. This scales it to the round screen and hands taps on.
 */
final class DrawnView extends View {
    private final DrawnScreen screen;
    private final CanvasPen pen;
    private float scale = 1f;
    private int down = -1;
    private float downX, downY;

    DrawnView(Context c, DrawnScreen screen, String description) {
        super(c);
        this.screen = screen;
        pen = new CanvasPen(c);
        setLayerType(View.LAYER_TYPE_SOFTWARE, null); // the glows are blurred
        setContentDescription(description);
    }

    @Override protected void onDraw(Canvas canvas) {
        scale = Math.min(getWidth(), getHeight()) / 480f;
        canvas.save();
        canvas.translate((getWidth() - 480 * scale) / 2, (getHeight() - 480 * scale) / 2);
        canvas.scale(scale, scale);
        pen.cv = canvas;
        screen.draw(pen);
        canvas.restore();
    }

    private int target(MotionEvent e) {
        if (scale <= 0) return -1;
        return screen.hit((e.getX() - (getWidth() - 480 * scale) / 2) / scale, (e.getY() - (getHeight() - 480 * scale) / 2) / scale);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) { down = target(e); downX = e.getX(); downY = e.getY(); return true; }
        if (a == MotionEvent.ACTION_CANCEL) { down = -1; return true; }
        if (a != MotionEvent.ACTION_UP) return true;
        // A tap, not a drag: down and up on the same control, never past the touch slop (RoundSetup.isTap's rule).
        float slop = android.view.ViewConfiguration.get(getContext()).getScaledTouchSlop();
        int t = target(e);
        boolean tap = down >= 0 && down == t && Math.hypot(e.getX() - downX, e.getY() - downY) <= slop;
        down = -1;
        if (!tap) return true;
        performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        screen.tap(t);
        invalidate();
        return true;
    }
}
