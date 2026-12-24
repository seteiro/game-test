.include "shared.s"
// A second train has private position, traction, passengers and dwell time.
// Exchange the working registers in memory to reuse the same integrator.
.macro exchange a,b
 ldr w6,[x28,#\a]
 ldr w7,[x28,#\b]
 str w6,[x28,#\b]
 str w7,[x28,#\a]
.endm
.globl swap_train
.text
.p2align 2
swap_train:
 exchange POS,POS2
 exchange VEL,VEL2
 exchange STOP,STOP2
 exchange SEATS,SEATS2
 exchange SPEED,SPEED2
 exchange CHAIN,CHAIN2
 exchange FORCE,FORCE2
 exchange LAPS,LAPS2
 exchange HEIGHTM,HEIGHT2
 ldr w6,[x28,#CARID]
 eor w6,w6,#1
 str w6,[x28,#CARID]
 ret

.globl setup_trains
setup_trains:
 setv CARID,0
 setv SECOND,0
 setv CHAIN2,0
 setv SPEED2,0
 setv SEATS2,0
 setv LAPS2,0
 setv RELEASE,0
 setv HEIGHTM,0
 setv HEIGHT2,0
 setv FORCE2,10
 ldr w0,[x28,#CLOSED]
 cbz w0,1f
 ldr w0,[x28,#COUNT]
 cmp w0,#36
 b.lo 1f
 // Outside the station block, spaced halfway around the circuit.
 lsl w0,w0,#2
 scvtf s0,w0
 str s0,[x28,#POS2]
 fmov s0,#10.0
 str s0,[x28,#VEL2]
 setv STOP2,0
 setv SECOND,1
1: ret

.globl change_signal
change_signal:
 save
 mov w19,w0
 cbz w19,2f
 ldr w0,[x28,#COUNT]
 cmp w0,#3
 b.lo 5f
 cmp w19,#2
 b.ne 2f
 ldr w0,[x28,#CLOSED]
 cbz w0,5f
2:
 bl empty_trains
 bl dispatch
 str w19,[x28,#SIGNAL]
 cbnz w19,3f
 setv SECOND,0
 setv SPEED,0
 setv CHAIN,0
 setv POS,0
3:
 mov w0,w19
 bl announce
 b 6f
5:
 setv NOTICE,120
 mov w0,#8
 bl announce
6: restore

.globl empty_trains
empty_trains:
 enter
 bl unload
 setv CARID,1
 bl unload
 setv CARID,0
 setv SEATS2,0
 leave

.globl announce
announce:
 str w0,[x28,#NEWS]
 setv SCROLL,0
 ret

.globl calendar
calendar:
 ldr w0,[x28,#TICK]
 mov w1,#120
 udiv w2,w0,w1
 mov w1,#30
 udiv w3,w2,w1
 msub w4,w3,w1,w2
 add w4,w4,#1
 str w4,[x28,#DAY]
 and w4,w3,#7
 str w4,[x28,#MONTH]
 lsr w4,w3,#3
 add w4,w4,#1
 str w4,[x28,#YEAR]
 ldr w1,[x28,#RELEASE]
 cbz w1,1f
 sub w1,w1,#1
 str w1,[x28,#RELEASE]
1:
 ldr w1,[x28,#SCROLL]
 add w1,w1,#1
 str w1,[x28,#SCROLL]
 cmp w1,#890
 b.lt 3f
 ubfx w0,w0,#8,#2
 add w0,w0,#4
 b announce
3: ret
