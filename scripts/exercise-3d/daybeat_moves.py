"""Movements TalktoFit doesn't have, written for its motion code (motions/README.md there). See build-moves.sh."""
import copy
from lib import *
import shapes
from flow import rep
from sets.a_squat import UP_, SIDES_, smith
from sets.r_cardio import run
from sets.q_mobility import SLOW
from sets.i_raise import landmine
from sets.d_hinge import flat_db

def entry(name): return next(e for e in ALL if e['name'] == name)

def like(new, src, muscle, keys=None, base=None, drop=(), modes=None, **kw):
    """The movement `src` under another name, with what differs."""
    old = entry(src); e = dict(old, name=new, id=slug(new), muscles=muscles(muscle), spec=dict(old['spec']))
    e['spec']['base'] = {**{k: v for k, v in old['spec']['base'].items() if k not in drop}, **(base or {})}
    e['spec']['modes'] = {**{k: v for k, v in old['spec']['modes'].items() if k not in drop}, **(modes or {})}
    if keys is not None: e['spec']['keys'] = keys
    for k in ('times', 'flow'):
        if k in kw: v = kw.pop(k); e['spec'][k] = rep(v) if isinstance(v, tuple) else v
    e.update(kw); e['set'] = 't_daybeat'; ALL.append(e); return e

def hold(name, muscle, a, b=None, base=None, seconds=5.0, **kw):
    ex(name, muscle, [a, b or a], seconds, HOLD, base, **kw)

def both(*gears): return lambda g: [x(g) for x in gears if x]

# --- equipment
def mat(z0=-1.0, z1=1.0): return lambda g: g.mat(z0, z1)
def band_between(g): g.stretch(lambda i: g.grip('L', i), lambda i: g.grip('R', i))
def band_from(points):
    """A band to each hand from a fixed place, with the post it is tied to."""
    def f(g):
        for (s, k), p in zip(SIDES_, points):
            p = V(*p); g.beam([p[0], 0, p[2]], [p[0], p[1] + .05, p[2]], .06); g.stretch(p, lambda i, k=k: g.grip(k, i))
    return f
def dome(c=(0, 0, 0), r=.33, h=.20):
    def f(g):
        x, y, z = c
        shapes.tube(g.mesh, [x, y, z], [x, y + .035, z], r + .02, 0x2B2F36)
        for i in range(8):
            a, b = i / 8, (i + 1) / 8
            shapes.tube(g.mesh, [x, y + .03 + h * a, z], [x, y + .03 + h * b, z], r * float(np.sqrt(1 - a * a * .92)), 0x3D7FD6)
    return f
def gym_ball(c, r=.30): return lambda g: shapes.ball(g.mesh, list(c), r, 0x3D7FD6)
def wheel(g):
    g.rod(lambda i: g.grip('L', i), lambda i: g.grip('R', i), .016)
    g.move(0, .20, .20, 0x1F2328, lambda i: g.mid(i) + V(-.028, 0, 0), lambda i: g.mid(i) + V(.028, 0, 0))
def plate_hung(g):
    at = lambda i: g.at('hips', i) + V(0, -.34, .14)
    g.cable(lambda i: g.at('hips', i) + V(0, -.02, .12), at, .007)
    g.move(0, .34, .34, 0x1F2328, lambda i: at(i) + V(-.03, 0, 0), lambda i: at(i) + V(.03, 0, 0))
def knee_pad(g): g.pad(('shin',), UP_, (.44, .22, .08))
def box_under(h, z): return lambda g: g.box([0, h / 2 * g.S, z * g.S], [.45, h * g.S, .35], 0xC9A67B, .015)

# --- barbell, dumbbell, kettlebell
like('EZ-bar curl', 'Barbell Curl', 'bi fa.5', prop='ez')
like('High-bar squat', 'Barbell Squat', 'q g.85 ad.5 lb.3 h.3', keys=[dict(drop=.004, lean=2), dict(drop=.250, lean=30)])
like('Split squat', 'Split Squat Isometric Hold', 'q g.9 ad.4 h.4', keys=[dict(drop=.03, lean=3), dict(drop=.204, lean=5)], times=REP, seconds=3.6)
like('Kettlebell deadlift', 'Kettlebell Sumo Deadlift', 'g h.9 q.6 lb.5', base=dict(fw=.105, fo=16, kn=(.4, 0, 1)), keys=[dict(drop=.17, lean=52, h=(-.135, -.63, .04)), dict(drop=.004, lean=0, h=(-.135, -.62, .10))])
like('Dumbbell Romanian deadlift', 'Dumbbell Stiff Leg Deadlift', 'h g.85 lb.5', keys=[dict(drop=.004, lean=0, u=(.10, -1, .22)), dict(drop=.055, lean=68)])
like('Dumbbell calf raise', 'Kettlebell Calf Raise', 'ca', prop='dumbbell', held='LR')
like('Dumbbell hip thrust', 'Barbell Hip Thrust', 'g h.5', prop=None, held=None, base=dict(h=(-.10, -.50, .14)), drop=('bar', 'gw', 'th'),
     modes=dict(arm='ik'), gear=both(entry('Barbell Hip Thrust')['gear'], lambda g: flat_db(g, -.07)))
like('Dumbbell close-grip press', 'Dumbbell Bench Press', 'tr ch.6 fd.4', keys=[dict(h=(-.085, -.02, .64), el=(.5, -1, -.2)), dict(h=(-.075, -.14, .12), el=(.35, -1, -.3))])
like('Renegade row', 'Kettlebell Renegade Rows', 'ub la.9 co.9 tr.4 bi.5 rd.5', prop='dumbbell')
like('Kettlebell clean and press', 'Dumbbell Single Arm Clean And Press', 'fd g.8 sd.7 q.7 tr.7 tp.6 h.6', prop='kettlebell')
press = entry('Barbell Overhead Press'); lo, hi = press['spec']['keys'][0], press['spec']['keys'][1]
like('Push press', 'Barbell Overhead Press', 'fd sd.7 tr.8 q.5 g.4', keys=[lo, {**lo, 'drop': .075, 'lean': 4}, {**hi, 'drop': .004}],
     times=[(0, 0), (.05, 0), (.2, 1), (.23, 1), (.4, 2), (.6, 2), (.88, 0), (1, 0)])
like('Landmine squat', 'Dumbbell Goblet Squat', 'q g.85 ad.5 co.35', prop=None, held=None, rig='grip', gear=landmine(), camera=(1, .22, .6))

# --- dips, pull-ups, core
like('Weighted dip', 'Parallel Bar Dips', 'tr ch.8 fd.6', gear=both(entry('Parallel Bar Dips')['gear'], plate_hung))
like('Assisted dip', 'Parallel Bar Dips', 'tr ch.7 fd.5', base=dict(kb=96), gear=both(entry('Parallel Bar Dips')['gear'], knee_pad))
like('Negative pull-up', 'Pull Ups', 'la ub.8 bi.8 fa.5', times=[(0, 1), (.08, 1), (.72, 0), (.78, 0), (.9, 1), (1, 1)], seconds=6.0)
like("Captain's chair leg raise", "Captain's Chair Knee Raise", 'co hf.9', keys=[dict(hf=-1, kb=6), dict(hf=94, kb=6, bend=12, lean=-4)])
like('Plank shoulder tap', 'Kettlebell Renegade Rows', 'co fd.6 ob.6 tr.4', prop=None, held=None, rig='palm', base=dict(th=(0, 0, 1)),
     keys=[dict(h=(.17, .03, 0)), dict(hL=(-.07, .50, .02), hR=(.17, .03, 0), pin=(.035, 0, -1.39)), dict(hR=(-.07, .50, .02), hL=(.17, .03, 0), pin=(-.035, 0, -1.39))],
     modes=dict(hand='w'), gear=mat(-1.6, .6))
ex('Ab wheel rollout', 'co la.6 tr.4 fd.4', [dict(lean=48, hf=-6, kb=84, h=(.09, .10, .50), bend=12, nod=-8), dict(lean=84, hf=-46, kb=44, h=(.09, .10, .96), bend=2, nod=-14)], 3.8, REP,
   dict(pin=(0, .056, 0), th=(-1, 0, 0), el=(.6, .2, -.6), ap=62, ha=2), root='pin', at='knees', leg='fk', lf='w', arm='ik', hand='w', rig='grip', gear=both(mat(-.5, .5), wheel), camera=(1, .22, .45))
ex('Handstand push-up', 'fd sd.6 tr.9 tp.4 co.4', [dict(hip=(0, 1.385, 0), lean=178), dict(hip=(0, 1.15, .02), lean=172, nod=-22)], 3.4, REP,
   dict(h=(.25, 0, .02), el=(1, .2, .2), hf=0, kb=3, ha=2, ap=40, nod=-16), root='fix', leg='fk', arm='flat', rig='palm-flat', camera=(.7, .2, 1))

# --- bands, ropes, ball and BOSU
ex('Band pull-apart', 'rd ub.9 tp.5', [dict(u=(.10, 0, 1), eb=10), dict(u=(1, 0, .06), eb=8)], 3.0, REP, dict(fw=.075, fo=9, drop=.004, el=(.3, -1, 0), tw=92), rig='grip', gear=band_between, camera=(.35, .2, 1))
like('Band pushdown', 'Cable Rope Pushdown', 'tr', gear=band_from([(-.06, 2.05, .50), (.06, 2.05, .50)]))
like('Band chest press', 'Cable Chest Press', 'ch tr.7 fd.6 co.3', gear=band_from([(-.34, 1.30, -.75), (.34, 1.30, -.75)]))
def slam_rope(g):
    anchor = V(0, .06, 2.0); g.beam([0, 0, 2.0], [0, .14, 2.0], .16)
    for s, k in SIDES_: g.stretch(anchor + V(s * .05, 0, 0), lambda i, k=k: g.grip(k, i), .045, 0x2B2F36)
ex('Battle rope slams', 'fd sd.6 la.8 co.8 q.5 g.4', [dict(h=(.04, .42, .26), drop=.004, lean=-2), dict(h=(.02, -.50, .34), drop=.14, lean=40)], 1.6, [(0, 0), (.34, 0), (.52, 1), (.68, 1), (1, 0)],
   dict(fw=.13, fo=16, kn=(.3, 0, 1), th=(-.5, .2, 1), el=(.7, -.7, -.2), nod=-8), arm='ik', rig='grip', gear=slam_rope, camera=(1, .2, .55))
like('BOSU squat', 'Barbell Squat', 'q g.85 ad.5 co.4 ca.4', prop=None, held=None, rig='palm', drop=('bar', 'gw', 'th', 'arm', 'barf', 'load'),
     keys=[{**LOOSE, 'drop': .004, 'lean': 2}, {**FRONT, 'drop': .225, 'lean': 38}], modes=dict(raised=lambda S: .22), gear=dome((0, 0, .02), .34, .19))
def hands_up(new, src, muscle, y=.19, turn=8, **kw):
    """A floor movement with the hands on something y high: the body tips up by `turn` degrees about the toes."""
    old = entry(src)
    def up(k):
        k = dict(k)
        if 'lean' in k: k['lean'] = k['lean'] - turn
        if 'ap' in k: k['ap'] = k['ap'] + turn
        if 'h' in k: k['h'] = (k['h'][0], y, k['h'][2])
        return k
    e = like(new, src, muscle, gear=dome((0, 0, 0), .33, y - .03), **kw)
    e['spec']['base'] = up(e['spec']['base']); e['spec']['keys'] = [up(k) for k in e['spec']['keys']]
hands_up('BOSU push-up', 'Wide Push-Up', 'ch tr.7 fd.6 co.5')
hands_up('BOSU plank', 'Hand Plank', 'co fd.5 ob.5 g.3')
like('BOSU pike', 'Suspension Pike', 'co fd.6 hf.6', base=dict(h=(.17, .19, .02)), gear=dome((0, 0, 0), .33, .16),
     keys=[dict(lean=76, pin=(0, .69, 0), hf=-8, kb=4, ap=40), dict(lean=132, pin=(0, .68, .02), hf=74, kb=4, ap=30, nod=-20)])
like('Stability ball crunch', 'Crunches', 'co ob.3', base=dict(hip=(0, .52, -.46), kn=(.1, 1, 0), fw=.075), modes=dict(root='fix'), keys=[dict(lean=-84, bend=-4, nod=6), dict(lean=-66, bend=30, nod=14)], gear=gym_ball((0, .23, -.66), .25))

# --- walking and running
run('Walking', 1.15, L=.17, B=.19, duty=.62, lift=.07, heel=16, lean=2, arms=16, bounce=.014)
run('Sprints', .56, L=.30, B=.46, duty=.28, lift=.44, heel=60, lean=15, arms=56, bounce=.024, low=.028)

# --- yoga
TALL = dict(fw=.045, fo=6, kn=(.08, 0, 1))
hold('Chair pose', 'q g.8 co.5 ub.4', dict(drop=.17, lean=30), dict(drop=.176, lean=32),
     {**TALL, 'u': (.14, .9, .55), 'el': (1, 0, 0), 'eb': 6, 'tw': 92, 'nod': -6}, camera=(1, .2, .5))
hold('Warrior I', 'q g.8 hf.5 sd.4', dict(drop=.168, hip=(0, 0, 0)), dict(drop=.174),
     dict(fzR=.34, fzL=-.40, fwR=.075, fwL=.085, foR=4, foL=42, fpL=0, kn=(.06, 0, 1), knL=(.25, 0, 1), lean=0, bend=-4, u=(.14, 1, .03), el=(1, 0, 0), eb=6, tw=92, nod=-8), root='high', camera=(1, .18, .45))
hold('Warrior II', 'q g.8 ad.6 sd.6', dict(hip=(.14, 0, 0)), dict(hip=(.145, 0, 0)),
     dict(fwR=.34, fwL=.34, foR=88, foL=12, knR=(1, 0, .05), knL=(-.1, 0, 1), drop=.17, u=(1, 0, 0), el=(0, -.3, -1), eb=4, tw=180, look=78), camera=(.15, .18, 1))
hold('Triangle pose', 'ob h.7 ad.5 g.4', dict(side=62, pside=16), dict(side=64, pside=16),
     dict(fwR=.30, fwL=.30, foR=88, foL=10, knR=(1, 0, .05), drop=.08, hip=(-.07, 0, 0), u=(1, 0, 0), el=(0, 0, -1), eb=3, tw=92, look=-55), camera=(.1, .18, 1))
hold('Tree pose', 'ca co.6 g.5', dict(pside=-1.0, hip=(.006, 0, 0)), dict(pside=1.0, hip=(-.006, 0, 0)),
     dict(fwR=.022, foR=4, knR=(.06, 0, 1), hfL=34, haL=58, hrL=0, kbL=128, apL=24, drop=.004, u=(.10, 1, .02), el=(1, 0, 0), eb=14, tw=92), root='bal', legL='fk', lf='w', stand='R', camera=(.25, .16, 1))
like('Downward dog', 'Pike Push-Up', 'fd h.7 ca.7 tr.5 ub.5', keys=[dict(lean=134, hip=(0, .86, -.44), nod=-8), dict(lean=135, hip=(0, .862, -.442), nod=-8)], base=dict(fp=24), times=HOLD, seconds=5.0, gear=mat(-1.35, .35))
like('Sun salutation', 'Chair pose', 'co sd.6 h.7 lb.5', base=dict(drop=.004, lean=0, fw=.045, el=(1, 0, 0), eb=6),
     keys=[dict(lean=-6, bend=-14, u=(.12, 1, -.15), nod=-14), dict(lean=2, u=(.22, -1, .05), nod=0), dict(lean=78, bend=46, drop=.03, u=(.06, -1, .1), nod=20), dict(lean=2, u=(.22, -1, .05), nod=0)],
     times=[(0, 0), (.14, 0), (.34, 1), (.40, 1), (.60, 2), (.74, 2), (.90, 3), (1, 0)], seconds=8.0)
SITG = dict(hip=(0, .110, 0), u=(.14, -.25, 1), el=(.8, 0, -.4), eb=8, tw=92)
def sit(name, muscle, a, b, base, **kw): ex(name, muscle, [a, b], 6.0, [(0, 0), (.08, 0), (.4, 1), (.7, 1), (.96, 0), (1, 0)], {**SITG, **base}, **{'root': 'fix', 'leg': 'follow', 'rig': 'palm', 'gear': mat(-.6, 1.15), 'camera': (1, .25, .35), **kw})
FORE = dict(ft=(.075, -.025, .84), kn=(0, 1, 0), ap=-6)
sit('Seated forward fold', 'h lb.7 ca.4', dict(lean=2, bend=4), dict(lean=34, bend=34, nod=14), {**FORE})
sit('Hamstring stretch', 'h ca.4 lb.4', dict(lean=6, bend=4, twist=-6), dict(lean=34, bend=24, twist=-10, nod=10), {**FORE, 'ftL': (.03, -.04, .38), 'knL': (1, .1, .2)})
sit('Boat pose', 'co hf.8 q.4', dict(lean=-34, bend=4), dict(lean=-36, bend=6), {'hip': (0, .085, 0), 'ft': (.07, .50, .66), 'kn': (0, 1, -.4), 'ap': 20, 'u': (.22, -.04, 1), 'eb': 6}, camera=(1, .18, .3))
sit('Pigeon pose', 'g hf.7 ab.5', dict(lean=6, bend=-6, nod=-6), dict(lean=28, bend=10, nod=8),
    {'hip': (0, .135, 0), 'ftR': (-.10, -.06, .34), 'knR': (1, .05, .35), 'ftL': (.10, -.075, -.855), 'knL': (0, -1, 0), 'apL': 70, 'u': (.30, -.8, .75), 'eb': 46}, gear=mat(-1.0, .9), camera=(1, .3, .45))
ex("Child's pose", 'lb la.6 g.4', [dict(bend=10), dict(bend=13)], 5.0, HOLD,
   dict(lean=86, hf=66, kb=150, ap=70, ha=12, h=(.17, 0, .72), el=(.7, .4, -.4), hy=0, pin=(0, .056, 0), nod=-6), root='pin', at='knees', axes=(0, 1, 1), leg='fk', arm='flat', lf='w', rig='palm-flat', gear=mat(-.7, .9), camera=(1, .25, .45))
ex('Camel pose', 'q co.8 ch.6 hf.6', [dict(lean=-18, bend=-26, nod=-22), dict(lean=-22, bend=-30, nod=-26)], 5.0, HOLD,
   dict(pin=(0, .056, 0), hf=-6, kb=82, ap=62, ha=3, u=(.22, -.72, -.66), el=(.4, 0, 1), eb=8, tw=92), root='pin', at='knees', leg='fk', lf='w', rig='palm', gear=mat(-.7, .35), camera=(1, .2, .35))

# --- Pilates
like('Pilates hundred', 'Hollow Body Hold', 'co hf.6', base=dict(u=(.30, -1, .20), tw=180, eb=4), times=[(0, 0), (.25, 1), (.5, 0), (.75, 1), (1, 0)], seconds=2.0,
     keys=[dict(hf=112, lean=-88, bend=26, u=(.30, -1, .34)), dict(hf=112, lean=-88, bend=26, u=(.30, -1, .08))])
like('Pilates roll-up', 'Sit-Up', 'co hf.5', base=dict(hf=93, kb=3, ap=24, ha=1, el=(1, 0, 0), eb=6, tw=92), drop=('fw', 'fo', 'fz', 'kn', 'hd'),
     keys=[dict(bend=0, u=(.10, 1, .06)), dict(bend=30, lean=-74, nod=16, u=(.08, .25, 1)), dict(bend=44, lean=8, nod=20, u=(.06, -.25, 1))],
     modes=dict(leg='fk', lf='w'), seconds=5.0)

# --- Smith machine and the last stretch
like('Smith machine Romanian deadlift', 'Smith Machine Sumo Romanian Deadlift', 'h g.8 lb.6', base=dict(fw=.075, fo=9, gw=.15, kn=(.12, 0, 1)), keys=[dict(drop=.004, lean=0), dict(drop=.05, lean=66)])
like('Smith machine split squat', 'Smith Machine Bulgarian Split Squat', 'q g.85 ad.4 h.35', base=dict(fzR=.30, fzL=-.36, fyL=0, fpL=48, knL=(.05, -.3, 1), hip=(0, 0, 0)),
     keys=[dict(drop=.04, lean=4), dict(drop=.204, lean=6)], gear=lambda g: smith(g))
like('Smith machine hip thrust', 'Barbell Hip Thrust', 'g h.5', gear=both(entry('Barbell Hip Thrust')['gear'], lambda g: smith(g)), modes=dict(ghost=True), camera=(.9, .22, .9))
ex('Hip flexor stretch', 'hf q.5 g.3', [dict(drop=.250, hip=(0, 0, -.03), lean=2, bend=0), dict(drop=.262, hip=(0, 0, .07), lean=-3, bend=-6)], 5.0, SLOW,
   dict(fw=.060, fo=4, fzR=.34, fzL=-.40, fpL=72, knR=(.05, 0, 1), knL=(.03, -1, .35), u=(.22, -1, .12), el=(1, 0, -.3), eb=40, tw=70), root='high', rig='palm', gear=lambda g: g.mat(-1.0, .2), camera=(1, .16, .35))
