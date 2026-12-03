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
 * the right screen. The words come from TileWords; each tile names what it shows and where a tap goes. UNSURE until
 * his watch builds it: the Tiles library's API is used from memory here (this machine has no Android libraries).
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
        LayoutElementBuilders.Column col = new LayoutElementBuilders.Column.Builder()
                .addContent(text(w[0], 14, WatchStyle.LABEL, true))
                .addContent(text(w[1], 20, WatchStyle.FG, true))
                .addContent(text(w[2], 14, WatchStyle.MUTED, false))
                .build();
        LayoutElementBuilders.Box box = new LayoutElementBuilders.Box.Builder()
                .setWidth(DimensionBuilders.expand()).setHeight(DimensionBuilders.expand())
                .setModifiers(new ModifiersBuilders.Modifiers.Builder()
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

    private static LayoutElementBuilders.Text text(String s, float sp, int color, boolean bold) {
        return new LayoutElementBuilders.Text.Builder()
                .setText(s)
                .setMaxLines(2)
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
