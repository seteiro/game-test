.include "shared.s"
.const
constants:
.float 0.35, 0.0019, 4.905, 0.016666667, 0.022222222, 3.6, 0.0784, 0.05
.text
.p2align 2
.globl tick
tick:
 save
 ldr w0,[x28,#NOTICE]
 cbz w0,1f
 sub w0,w0,#1
 str w0,[x28,#NOTICE]
1:
 ldr w0,[x28,#RUN]
 cbz w0,Ldone
 ldr w0,[x28,#TICK]
 add w0,w0,#1
 str w0,[x28,#TICK]
 bl calendar
 bl walkers
 ldr w0,[x28,#AIR]
 cbnz w0,Lfly
 ldr w0,[x28,#SIGNAL]
 cbz w0,Ldone
 ldr w0,[x28,#COUNT]
 cmp w0,#3
 b.lo Ldone
 bl advance
 ldr w1,[x28,#SECOND]
 cbz w1,Ldone
 ldr w1,[x28,#AIR]
 cbnz w1,Ldone
 bl swap_train
 bl advance
 bl swap_train
 b Ldone
advance:
 save
 // Reserve the station approach and a minimum 4 1/2-cell block ahead.
 ldr w1,[x28,#SECOND]
 cbz w1,11f
 ldr s0,[x28,#POS2]
 ldr s1,[x28,#POS]
 fsub s0,s0,s1
 fcmp s0,#0.0
 b.ge 10f
 ldr w2,[x28,#COUNT]
 lsl w2,w2,#3
 scvtf s1,w2
 fadd s0,s0,s1
10:
 fcvtzu w1,s0
 cmp w1,#36
 b.hs 11f
 setv SPEED,0
 setv CHAIN,0
 b Ldone
11:
 ldr w0,[x28,#STOP]
 cbz w0,Lride
 sub w0,w0,#1
 str w0,[x28,#STOP]
 setv SPEED,0
 ldr w0,[x28,#SIGNAL]
 cmp w0,#2
 b.ne Ldone
 bl board
 b Ldone
Lride:
 ldr s0,[x28,#POS]
 fcvtzu w19,s0
 adrL x20,samples
 add x20,x20,x19,lsl #4
 ldp w0,w1,[x20,#4]
 sub w1,w1,w0
 mov w2,#3
 mul w1,w1,w2
 mov w2,#14
 udiv w1,w1,w2
 str w1,[x28,#HEIGHTM]
 ldr w21,[x20,#12]
 adrL x22,constants
 ldr s1,[x28,#VEL]
 fmul s2,s1,s1
 // Along-rail acceleration = -(rolling + drag*v^2) - g*sin(theta).
 ldp s3,s4,[x22]
 fmadd s3,s4,s2,s3
 fneg s3,s3
 ldr s4,[x22,#8]
 cmp w21,#3
 b.ne 1f
 fadd s3,s3,s4
1:
 cmp w21,#2
 b.ne 2f
 fsub s3,s3,s4
2:
 cmp w21,#6
 b.ne 3f
 fmov s3,#10.0
3:
 cmp w21,#7
 b.eq 4f
 cbnz w21,5f
4:
 fmov s3,#-13.0
5:
 ldr s4,[x22,#12]
 fmadd s1,s3,s4,s1
 fmov s4,#5.0
 fmax s1,s1,s4
 cmp w21,#2
 cset w0,eq
 str w0,[x28,#CHAIN]
 b.ne 6f
 fmov s1,#6.5
6:
 str s1,[x28,#VEL]
 ldr s3,[x22,#20]
 fmul s3,s1,s3
 fcvtnu w0,s3
 str w0,[x28,#SPEED]
 ldr w1,[x28,#PEAK]
 cmp w0,w1
 csel w1,w0,w1,hi
 str w1,[x28,#PEAK]
 // Lateral g on bends (effective banked radius 13m).
 mov w23,#0
 sub w0,w21,#4
 cmp w0,#1
 b.hi 7f
 ldr s3,[x22,#24]
 fmul s3,s3,s2
 fcvtnu w23,s3
 ldr w0,[x28,#MAXLAT]
 cmp w0,w23
 csel w0,w0,w23,hi
 str w0,[x28,#MAXLAT]
7:
 // Smooth vertical transitions over a six-sample neighbourhood.
 mov w24,#10
 cmp w19,#3
 b.lo 8f
 ldr w0,[x28,#COUNT]
 lsl w0,w0,#3
 sub w0,w0,#3
 cmp w19,w0
 b.hs 8f
 ldur w0,[x20,#-36]
 ldr w1,[x20,#60]
 cmp w0,w1
 b.eq 8f
 cmp w0,#3
 ccmp w1,#2,#4,ne
 b.ne 8f
 ldr s3,[x22,#28]
 fmul s3,s3,s2
 fcvtnu w0,s3
 add w24,w24,w0
8:
 str w24,[x28,#VERTICAL]
 cmp w23,w24
 csel w24,w23,w24,gt
 str w24,[x28,#FORCE]
 ldr w0,[x28,#MAXG]
 cmp w0,w24
 csel w0,w0,w24,gt
 str w0,[x28,#MAXG]
 // Three live scores, stored as tenths.
 ldr w1,[x28,#PEAK]
 ldr w2,[x28,#MAXH]
 ldr w3,[x28,#MAXLAT]
 add w4,w0,w1,lsr #1
 add w4,w4,w2,lsl #1
 mov w5,#99
 cmp w4,w5
 csel w4,w4,w5,lo
 str w4,[x28,#EXC]
 add w4,w0,w3
 add w4,w4,w1,lsr #2
 cmp w4,w5
 csel w4,w4,w5,lo
 str w4,[x28,#INTEN]
 add w4,w3,w0,lsr #2
 cmp w4,w5
 csel w4,w4,w5,lo
 str w4,[x28,#NAUSEA]
 cmp w23,#42
 b.gt Llaunch
 ldr s3,[x22,#16]
 fmadd s0,s1,s3,s0
 str s0,[x28,#POS]
 fcvtzu w0,s0
 ldr w1,[x28,#COUNT]
 lsl w1,w1,#3
 cmp w0,w1
 b.lo 9f
 ldr w2,[x28,#CLOSED]
 cbz w2,Llaunch
 ucvtf s4,w1
 fsub s0,s0,s4
 str s0,[x28,#POS]
 ldr w2,[x28,#LAPS]
 add w2,w2,#1
 str w2,[x28,#LAPS]
 b Ldone
9:
 cmp w19,#20
 b.hs Ldone
 cmp w0,#20
 b.lo Ldone
 setv STOP,130
 bl unload
 b Ldone
Llaunch:
 setv AIR,1
 setv CHAIN,0
 ldp w0,w1,[x20]
 stp w0,w1,[x28,#FX]
 cmp w19,#4
 b.lo 10f
 ldur w2,[x20,#-64]
 ldur w3,[x20,#-60]
 b 11f
10:
 ldp w2,w3,[x20,#64]
 sub w2,w2,w0
 sub w3,w3,w1
 sub w2,w0,w2
 sub w3,w1,w3
11:
 sub w2,w0,w2
 sub w3,w1,w3
 asr w2,w2,#2
 asr w3,w3,#2
 sub w3,w3,#5
 stp w2,w3,[x28,#DX]
 b Ldone
Lfly:
 cmp w0,#150
 b.ge Ldone
 add w0,w0,#1
 str w0,[x28,#AIR]
 cmp w0,#28
 b.hi Ldone
 b.ne 1f
 setv SFX,3
 setv SPEED,0
 setv RATE,350
 setv SIGNAL,0
 setv SECOND,0
 setv NEWS,3
 setv SCROLL,0
1:
 ldp w1,w2,[x28,#FX]
 ldp w3,w4,[x28,#DX]
 add w1,w1,w3
 add w2,w2,w4
 add w2,w2,w0,lsr #2
 stp w1,w2,[x28,#FX]
Ldone:
 restore
