package uk.co.personaltrainerapp.wear;

/**
 * Which of five zones a heart rate sits in: tenths of the estimated maximum, the split every watch uses and the app's
 * own (src/lib/heart-series.ts zoneOf): zone 1 under 60%, 2 from 60%, 3 from 70%, 4 from 80%, 5 from 90%, of the
 * reserve when the phone sent a resting rate. Zones
 * DESCRIBE a workout; nothing on the watch prescribes one. A maximum of 0 means the phone shows no zone, and nor does
 * the watch.
 */
final class Zones {
    private Zones() {}
    private static final double[] FROM = { 0, 0.6, 0.7, 0.8, 0.9 };

    /**
     * THE PHONE'S ONE DEFINITION (heart-series.ts zoneOf, B5, 12 Dec 2026): zones on the heart-rate reserve when the phone
     * sent a resting rate (resting + share x (max - resting)), else a share of the maximum; a reading above the maximum is
     * zone 5 and never stretches the scale.
     */
    static int zoneOf(int bpm, int estimatedMax, int restingBpm) {
        if (estimatedMax <= 0 || bpm <= 0) return 0;
        int rest = restingBpm > 0 && restingBpm < estimatedMax ? restingBpm : 0;
        int z = 1;
        for (int i = 0; i < FROM.length; i++) if (bpm >= rest + FROM[i] * (estimatedMax - rest)) z = i + 1;
        return z;
    }
}
