package uk.co.personaltrainerapp.wear;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.wear.protolayout.ActionBuilders;
import androidx.wear.protolayout.ColorBuilders;
import androidx.wear.protolayout.DimensionBuilders;
import androidx.wear.protolayout.LayoutElementBuilders;
import androidx.wear.protolayout.ModifiersBuilders;
import androidx.wear.protolayout.ResourceBuilders;
import androidx.wear.protolayout.TimelineBuilders;
import androidx.wear.tiles.RequestBuilders;
import androidx.wear.tiles.TileBuilders;
import androidx.wear.tiles.TileService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * THE TWO TILES (W-C 4): a kicker, a title and one line in the app's colours, the whole tile one tap into the app at
 * the right screen. The words come from TileWords; each tile names what it shows and where a tap goes.
 */
abstract class PtTile extends TileService {
    private static final String RESOURCES = "1";

    /** {kicker, title, line} */
    abstract String[] words(Context c);

    /** Where a tap opens: MainActivity's "open" extra ("home" or "timers"). */
    abstract String opens();

    /** How often the tile asks again, ms (0: only when the app asks it to). */
    long freshnessMs() { return 0; }

    @NonNull
    @Override
    protected ListenableFuture<TileBuilders.Tile> onTileRequest(@NonNull RequestBuilders.TileRequest request) {
        String[] w = words(this);
        // WHAT A TAP DOES IS A BUTTON, in the app's mint (23 Dec 2026): "6 exercises · Tap to start" is a line and a pill.
        int tap = w[2].indexOf("Tap to ");
        String line = tap < 0 ? w[2] : w[2].substring(0, tap).replace(" · ", ""), button = tap < 0 ? "" : w[2].substring(tap);
        LayoutElementBuilders.Column.Builder rows = new LayoutElementBuilders.Column.Builder()
                .addContent(text(w[0], 14, WatchStyle.LABEL, true, 1))
                .addContent(gap(2))
                .addContent(text(w[1].replace(" & ", "\n& "), w[1].length() > 24 ? 16 : 20, WatchStyle.FG, true, 3));
        if (!line.isEmpty()) rows.addContent(gap(2)).addContent(text(line, 14, WatchStyle.LABEL, false, 2));
        if (!button.isEmpty()) rows.addContent(gap(8)).addContent(new LayoutElementBuilders.Box.Builder()
                .setHeight(DimensionBuilders.wrap()).setWidth(DimensionBuilders.wrap())
                .setModifiers(new ModifiersBuilders.Modifiers.Builder()
                        .setBackground(new ModifiersBuilders.Background.Builder().setColor(ColorBuilders.argb(WatchStyle.MINT))
                                .setCorner(new ModifiersBuilders.Corner.Builder().setRadius(DimensionBuilders.dp(24)).build()).build())
                        .setPadding(new ModifiersBuilders.Padding.Builder().setStart(DimensionBuilders.dp(16)).setEnd(DimensionBuilders.dp(16))
                                .setTop(DimensionBuilders.dp(8)).setBottom(DimensionBuilders.dp(8)).build()).build())
                .addContent(text(button, 15, WatchStyle.ON_MINT, true, 1)).build());
        LayoutElementBuilders.Column col = rows.setWidth(DimensionBuilders.expand()).build();
        LayoutElementBuilders.Box box = new LayoutElementBuilders.Box.Builder()
                .setWidth(DimensionBuilders.expand()).setHeight(DimensionBuilders.expand())
                .setModifiers(new ModifiersBuilders.Modifiers.Builder()
                        .setBackground(new ModifiersBuilders.Background.Builder().setColor(ColorBuilders.argb(WatchStyle.GROUND)).build())
                        // Clear of the round edge.
                        .setPadding(new ModifiersBuilders.Padding.Builder().setStart(DimensionBuilders.dp(20)).setEnd(DimensionBuilders.dp(20)).build())
                        .setClickable(new ModifiersBuilders.Clickable.Builder().setId("open").setOnClick(
                                new ActionBuilders.LaunchAction.Builder().setAndroidActivity(
                                        new ActionBuilders.AndroidActivity.Builder()
                                                .setPackageName(getPackageName())
                                                .setClassName(MainActivity.class.getName())
                                                .addKeyToExtraMapping("open", new ActionBuilders.AndroidStringExtra.Builder().setValue(opens()).build())
                                                .build()).build()).build())
                        .build())
                .addContent(col)
                .build();
        TileBuilders.Tile.Builder t = new TileBuilders.Tile.Builder()
                .setResourcesVersion(RESOURCES)
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(box));
        if (freshnessMs() > 0) t.setFreshnessIntervalMillis(freshnessMs());
        return Futures.immediateFuture(t.build());
    }

    @NonNull
    @Override
    protected ListenableFuture<ResourceBuilders.Resources> onTileResourcesRequest(@NonNull RequestBuilders.ResourcesRequest request) {
        return Futures.immediateFuture(new ResourceBuilders.Resources.Builder().setVersion(RESOURCES).build());
    }

    private static LayoutElementBuilders.Spacer gap(float dp) { return new LayoutElementBuilders.Spacer.Builder().setHeight(DimensionBuilders.dp(dp)).build(); }

    private static LayoutElementBuilders.Text text(String s, float sp, int color, boolean bold, int lines) {
        return new LayoutElementBuilders.Text.Builder()
                .setText(s)
                .setMaxLines(lines)
                .setFontStyle(new LayoutElementBuilders.FontStyle.Builder()
                        .setSize(DimensionBuilders.sp(sp))
                        .setWeight(bold ? LayoutElementBuilders.FONT_WEIGHT_BOLD : LayoutElementBuilders.FONT_WEIGHT_NORMAL)
                        .setColor(ColorBuilders.argb(color))
                        .build())
                .build();
    }

    /** Asks both tiles to redraw (the phone sent a new session or timer). Never throws. */
    static void refresh(Context c) {
        try {
            TileService.getUpdater(c).requestUpdate(TodayTile.class);
            TileService.getUpdater(c).requestUpdate(TimerTile.class);
        } catch (Exception ignored) { /* no tile added */ }
    }
}
