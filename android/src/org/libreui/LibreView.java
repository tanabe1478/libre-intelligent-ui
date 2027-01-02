package org.libreui;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;
import org.json.*;
import java.util.*;

/** Feed validated protocol Frames from applyUpdate, not raw guest or network data.
 * One instance per answer. All methods run on Android's main thread. */
public final class LibreView extends LinearLayout {
    public interface Events { void send(JSONObject input); }
    private final Events events;
    private long revision;
    private int count;
    private Map<String,View> nodes = new HashMap<>();
    private Map<String,View> next;
    private final Context context;

    public LibreView(Context context, Events events) {
        super(context);
        this.context = context;
        this.events = events;
        setOrientation(VERTICAL);
        setPadding(dp(12), dp(12), dp(12), dp(12));
    }

    private int dp(int units) { return Math.round(units * getResources().getDisplayMetrics().density); }
    private TextView text(String value) {
        TextView label = new TextView(context);
        label.setTextSize(16);
        label.setText(value);
        label.setPadding(dp(4), dp(6), dp(4), dp(6));
        return label;
    }
    private void emit(long rev, String target, Object value) {
        if (rev != revision) return;
        try {
            JSONObject input = new JSONObject().put("revision", rev).put("target", target);
            if (value != null) input.put("value", value);
            events.send(input);
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }
    private static String path(String parent, JSONObject child, int index) throws JSONException {
        return parent + "/" + (child.has("key") ? "$" + child.getString("key").replace("~","~0").replace("/","~1") : "#" + index);
    }
    private void attach(LinearLayout group, View child, int index, boolean row) {
        if (group.getChildAt(index) == child) {
            LayoutParams params = (LayoutParams)child.getLayoutParams();
            if ((params.weight > 0) != row) child.setLayoutParams(new LayoutParams(row ? 0 : LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,row ? 1 : 0));
            return;
        }
        if (child.getParent() != null) ((ViewGroup)child.getParent()).removeView(child);
        group.addView(child,index,new LayoutParams(row ? 0 : LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,row ? 1 : 0));
    }
    public void render(JSONObject frame) throws JSONException {
        long rev = frame.getLong("revision");
        if (rev <= revision) throw new JSONException("Stale frame");
        count = 0;
        next = new HashMap<>();
        try {
            View root = build(frame.getJSONObject("view"),"root",rev,0);
            attach(this,root,0,false);
            while (getChildCount()>1) removeViewAt(1);
            nodes = next;
            revision = rev;
        } catch (JSONException | RuntimeException e) {
            removeAllViews(); nodes.clear(); throw e;
        } finally { next = null; }
    }
    private View build(JSONObject node, String id, long rev, int depth) throws JSONException {
        if (++count > 160 || depth > 12 || next.containsKey(id)) throw new JSONException("Invalid tree");
        String kind = node.getString("kind"), label = node.optString("label", "");
        View old = nodes.get(id);
        if (old != null && !kind.equals(old.getTag())) old = null;
        View result;
        switch (kind) {
            case "box": case "grid": case "card": case "row": {
                LinearLayout group = old == null ? new LinearLayout(context) : (LinearLayout)old;
                JSONArray children = node.getJSONArray("children");
                boolean row = (kind.equals("row") || kind.equals("grid")) && children.length() <= 3;
                group.setOrientation(row ? HORIZONTAL : VERTICAL);
                if (kind.equals("card")) {
                    GradientDrawable bg = new GradientDrawable();
                    bg.setStroke(dp(1),0x55888888); bg.setCornerRadius(dp(10));
                    group.setBackground(bg); group.setPadding(dp(10),dp(10),dp(10),dp(10));
                }
                for (int i=0;i<children.length();i++) {
                    JSONObject c = children.getJSONObject(i);
                    attach(group, build(c,path(id,c,i),rev,depth+1),i,row);
                }
                while (group.getChildCount()>children.length()) group.removeViewAt(children.length());
                result = group; break;
            }
            case "button": {
                Button b = old == null ? new Button(context) : (Button)old;
                b.setText(label); b.setAllCaps(false);
                b.setOnClickListener(v -> emit(rev,id,null));
                result = b; break;
            }
            case "toggle": case "checkbox": {
                CompoundButton button = old != null ? (CompoundButton)old : kind.equals("toggle") ? new Switch(context) : new CheckBox(context);
                button.setText(label); button.setChecked(node.getBoolean("checked"));
                button.setMinHeight(dp(48));
                button.setOnClickListener(v -> emit(rev,id,button.isChecked()));
                result = button; break;
            }
            case "slider": {
                LinearLayout group = old == null ? new LinearLayout(context) : (LinearLayout)old;
                group.setOrientation(VERTICAL);
                if (old == null) { group.addView(text("")); group.addView(new SeekBar(context)); }
                TextView caption = (TextView)group.getChildAt(0);
                SeekBar bar = (SeekBar)group.getChildAt(1);
                double lo=node.getDouble("min"), hi=node.getDouble("max"), step=node.getDouble("step"), value=node.getDouble("value");
                double steps=Math.floor((hi-lo)/step+1e-8);
                int ticks=(int)Math.min(1000000, steps);
                caption.setText(label+" · "+node.getString("value"));
                bar.setContentDescription(label); bar.setMinimumHeight(dp(48));
                bar.setMax(ticks); bar.setProgress(steps == 0 ? 0 : (int)Math.round((value-lo)/step/steps*ticks));
                bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    public void onStartTrackingTouch(SeekBar b) {}
                    public void onStopTrackingTouch(SeekBar b) {}
                    public void onProgressChanged(SeekBar b,int tick,boolean user) {
                        if(user && ticks>0) emit(rev,id,Math.min(hi,lo+Math.round(tick*steps/ticks)*step));
                    }
                });
                result=group; break;
            }
            case "select": {
                LinearLayout group = new LinearLayout(context);
                group.setOrientation(VERTICAL); group.addView(text(label));
                RadioGroup choices = new RadioGroup(context);
                JSONArray options = node.getJSONArray("options");
                for(int i=0;i<options.length();i++) {
                    String option = options.getString(i);
                    RadioButton button = new RadioButton(context);
                    button.setText(option); button.setChecked(option.equals(node.getString("value")));
                    button.setOnClickListener(v -> emit(rev,id,option)); choices.addView(button);
                }
                group.addView(choices); result=group; break;
            }
            case "progress": case "bars": {
                LinearLayout group = new LinearLayout(context); group.setOrientation(VERTICAL);
                group.addView(text(label));
                boolean single = kind.equals("progress");
                JSONArray values = single ? new JSONArray().put(node.getDouble("value")) : node.getJSONArray("values");
                double max = single ? node.getDouble("max") : 0;
                for (int i=0;i<values.length();i++) max=Math.max(max,values.getDouble(i));
                for (int i=0;i<values.length();i++) {
                    String name = single ? label : node.getJSONArray("labels").getString(i);
                    if(!single) group.addView(text(name+" · "+values.getString(i)));
                    ProgressBar progress = new ProgressBar(context,null,android.R.attr.progressBarStyleHorizontal);
                    progress.setContentDescription(name); progress.setMax(1000);
                    progress.setProgress(max==0 ? 0 : (int)(1000*(values.getDouble(i)/max)));
                    group.addView(progress);
                }
                result=group;break;
            }
            case "sankey": {
                LinearLayout group = new LinearLayout(context); group.setOrientation(VERTICAL);
                group.addView(text(label));
                JSONArray rows = node.getJSONArray("rows");
                for (int i=0;i<rows.length();i++) {
                    JSONArray path = rows.getJSONArray(i);
                    StringBuilder line = new StringBuilder(path.getString(0));
                    for(int j=1;j<path.length()-1;j++) line.append(" → ").append(path.getString(j));
                    group.addView(text(line.append(" · ").append(path.getString(path.length()-1)).toString()));
                }
                result=group; break;
            }
            case "table": {
                HorizontalScrollView scroll = new HorizontalScrollView(context);
                TableLayout table = new TableLayout(context); table.setContentDescription(label);
                JSONArray rows = node.getJSONArray("rows");
                for(int i=-1;i<rows.length();i++) {
                    JSONArray cells = i<0 ? node.getJSONArray("columns") : rows.getJSONArray(i);
                    TableRow row = new TableRow(context);
                    for(int j=0;j<cells.length();j++) {
                        TextView value=text(cells.getString(j)); if(i<0)value.setTypeface(Typeface.DEFAULT_BOLD);
                        row.addView(value);
                    }
                    table.addView(row);
                }
                scroll.addView(table); result=scroll; break;
            }
            case "divider": result=new View(context); result.setMinimumHeight(dp(1)); result.setBackgroundColor(0x55888888); break;
            case "resource": case "action": result=text("Not available"); break;
            case "title": case "badge": case "metric": case "text": case "caption": case "code": {
                TextView t = old == null ? text(label) : (TextView)old;
                t.setText(label);
                if(kind.equals("title") || kind.equals("metric")) { t.setTextSize(kind.equals("title")?20:26); t.setTypeface(Typeface.DEFAULT_BOLD); }
                if(kind.equals("code"))t.setTypeface(Typeface.MONOSPACE);
                if(kind.equals("caption") || kind.equals("badge"))t.setTextSize(14);
                result=t; break;
            }
            default: throw new JSONException("Unknown component");
        }
        result.setTag(kind); next.put(id,result); return result;
    }
}
