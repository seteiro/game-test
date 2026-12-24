.include "shared.s"
.const
// Physical ANSI codes. AppKit supplies the same codes under non-Latin layouts.
codes: .byte 1,3,32,2,38,37,11,40,17,35,7,6,8,15
.text
.p2align 2
.globl key
key:
 save
 setv SFX,1
 cmp w0,#9
 b.eq Lzoom
 cmp w0,#53
 b.eq Lquit
 cmp w0,#49
 b.eq Ltoggle
 cmp w0,#46
 b.eq Lmute
 cmp w0,#24
 b.eq Lplus
 cmp w0,#27
 b.eq Lminus
 cmp w0,#36
 b.eq Lbuild
 cmp w0,#12
 b.eq Lccw
 cmp w0,#14
 b.eq Lcw
 cmp w0,#5
 b.eq Lrotate
 cmp w0,#123
 b.hs Lpan
 cmp w0,#29
 b.eq Lhome
 cmp w0,#4
 b.eq Lsoundscape
 cmp w0,#21
 b.lo 10f
 cmp w0,#23
 b.hi 10f
 mov w1,#0
 cmp w0,#21
 b.eq Lsignal
 mov w1,#1
 cmp w0,#23
 b.eq Lsignal
 mov w1,#2
 b Lsignal
10:
 cmp w0,#51
 b.eq Lundo
 sub w1,w0,#18
 cmp w1,#2
 b.hi 1f
 mov w0,w1
 b Lpreset
1:
 adrL x1,codes
 mov w2,#0
2:
 ldrb w3,[x1,x2]
 cmp w3,w0
 b.eq 3f
 add w2,w2,#1
 cmp w2,#14
 b.lo 2b
 b Lexit
3:
 mov w0,w2
 b Ltool

.globl point
point:
 stp w1,w0,[x28,#PY]
 setv HOVER,0
 ldr w8,[x28,#ZOOM]
 cbnz w8,9f
 cmp w1,#43
 b.lt 9f
 cmp w1,#492
 b.ge 9f
 // Top faces are tested at their actual elevation. The frontmost wins.
 mov w2,#0
 mov w9,#-1000
11:
 mov w3,#0
12:
 project w4,w5,w2,w3
 mov w6,w5
 ground w5,w2,w3
 subs w4,w4,w0
 cneg w4,w4,lt
 subs w5,w5,w1
 cneg w5,w5,lt
 add w4,w4,w5,lsl #1
 cmp w4,#24
 b.hi 13f
 cmp w6,w9
 b.lt 13f
 mov w9,w6
 stp w2,w3,[x28,#MX]
 setv HOVER,1
13:
 add w3,w3,#1
 cmp w3,#GRID
 b.lo 12b
 add w2,w2,#1
 cmp w2,#GRID
 b.lo 11b
 // Clicking on a railhead at altitude should select its own footprint.
 ldr w4,[x28,#TOOL]
 cbz w4,9f
 cmp w4,#8
 b.lo 1f
 cmp w4,#10
 b.ne 9f
1:
 ldp w1,w0,[x28,#PY]
 ldr w4,[x28,#COUNT]
 adrL x5,samples
 mov w6,#0
 mov w7,#145
2:
 cmp w6,w4
 b.hs 9f
 ldp w8,w9,[x5,#64]
 sub w8,w8,w0
 sub w9,w9,w1
 sub w9,w9,#2
 mul w8,w8,w8
 madd w8,w9,w9,w8
 cmp w8,w7
 b.hs 3f
 mov w7,w8
 adrL x8,cells
 add x8,x8,x6,lsl #5
 ldp w8,w9,[x8]
 stp w8,w9,[x28,#MX]
3:
 add x5,x5,#128
 add w6,w6,#1
 b 2b
9: ret

.globl click
click:
 save
 setv SFX,1
 ldp w1,w0,[x28,#PY]
 cmp w1,#539
 b.lt 1f
 sub w0,w0,#5
 mov w1,#68
 udiv w0,w0,w1
 cmp w0,#14
 b.hs Lexit
 b Ltool
1:
 cmp w1,#42
 b.gt Lland
 sub w6,w0,#599
 cmp w6,#76
 b.hs 10f
 cmp w6,#38
 b.lo Lccw
 b Lcw
10:
 cmp w0,#475
 b.lo Lexit
 cmp w0,#512
 b.lo Lminus
 cmp w0,#560
 b.lo Lexit
 cmp w0,#598
 b.lo Lplus
 cmp w0,#680
 b.lo Lexit
 cmp w0,#792
 b.hs 2f
 sub w0,w0,#680
 mov w1,#37
 udiv w0,w0,w1
 cmp w0,#2
 b.hi Lexit
 b Lpreset
2:
 cmp w0,#837
 b.lo Lzoom
 cmp w0,#875
 b.lo Lmute
 cmp w0,#912
 b.lo Lrun
 b Ltoggle
Lland:
 cmp w0,#12
 b.lo 10f
 cmp w0,#201
 b.hs 10f
 cmp w1,#55
 b.lt 10f
 cmp w1,#202
 b.gt 10f
 cmp w1,#162
 b.lt Lexit
 sub w1,w0,#12
 mov w6,#63
 udiv w1,w1,w6
 b Lsignal
10:
 // Hit the projected tip first, even when several cells above its base.
 ldr w6,[x28,#TOOL]
 cbz w6,8f
 cmp w6,#8
 b.hs 8f
 ldr w6,[x28,#CLOSED]
 cbnz w6,8f
 ldp w6,w7,[x28,#TX]
 project w9,w10,w6,w7
 ldr w6,[x28,#TH]
 mov w7,#14
 msub w10,w6,w7,w10
 sub w10,w10,#8
 sub w9,w9,w0
 sub w10,w10,w1
 mul w9,w9,w9
 madd w9,w10,w10,w9
 cmp w9,#144
 b.lo Lbuild
8:
 ldr w0,[x28,#HOVER]
 cbz w0,Lexit
 ldp w19,w20,[x28,#MX]
 mov w6,#24
 madd w6,w20,w6,w19
 adrL x21,map
 add x21,x21,x6,lsl #2
 ldr w22,[x28,#TOOL]
 cbz w22,Lstation
 cmp w22,#10
 b.eq Lremove
 cmp w22,#8
 b.lo Lcheck
 mov w6,#1
 cinc w6,w6,eq
 str w6,[x21]
 cmp w6,#1
 b.ne 12f
 // A new footpath cuts through the terraces at the same grade as the gate.
 adrL x6,levels
 mov w7,#24
 madd w7,w20,w7,w19
 str wzr,[x6,x7,lsl #2]
12:
 bl routes
 b Lexit
Lremove:
 adrL x6,cells
 ldr w7,[x28,#COUNT]
 mov w0,#0
1:
 cmp w0,w7
 b.hs 2f
 ldp w1,w2,[x6]
 cmp w1,w19
 ccmp w2,w20,#0,eq
 b.eq Ltrim
 add w0,w0,#1
 add x6,x6,#32
 b 1b
2:
 mov w0,#3
 str w0,[x21]
 bl routes
 b Lexit
Lstation:
 bl relocate
 ldr w0,[x28,#FACING]
 str w0,[x28,#STARTD]
 mov w0,#0
 bl trim
 stp w19,w20,[x28,#SX]
 stp w19,w20,[x28,#TX]
 mov w0,#1
 str w0,[x21]
 bl routes
 setv TOOL,1
 mov w0,#0
 bl append
 b Lexit
Lcheck:
 // Select an existing cell to replace the remainder, or the target to extend.
 ldp w6,w7,[x28,#TX]
 cmp w19,w6
 ccmp w20,w7,#0,eq
 b.eq Lbuild
 adrL x6,cells
 ldr w7,[x28,#COUNT]
 mov w0,#1
1:
 cmp w0,w7
 b.hs Lbad
 add x6,x6,#32
 ldp w1,w2,[x6]
 cmp w1,w19
 ccmp w2,w20,#0,eq
 b.eq 2f
 add w0,w0,#1
 b 1b
2:
 bl trim
Lbuild:
 ldr w0,[x28,#TOOL]
 cmp w0,#7
 b.hi Lexit
 ldr w1,[x28,#COUNT]
 cbz w1,Lbad
 ldr w1,[x28,#CLOSED]
 cbnz w1,Lbad
 setv DIRTY,1
 setv RUN,0
 bl append
 b Lexit
Ltool:
 setv ZOOM,0
 cmp w0,#11
 b.eq Lundo
 cmp w0,#12
 b.eq Lclear
 cmp w0,#13
 b.eq Lrun
 str w0,[x28,#TOOL]
 b Lexit
Lclear:
 setv TOOL,0
 mov w0,#0
 b Ltrim
Lundo:
 ldr w0,[x28,#COUNT]
 cbz w0,Lexit
 sub w0,w0,#1
 cbnz w0,Ltrim
 setv TOOL,0
Ltrim:
 bl trim
 b Lexit
Lrotate:
 ldr w0,[x28,#FACING]
 add w0,w0,#1
 and w0,w0,#3
 str w0,[x28,#FACING]
 ldr w0,[x28,#COUNT]
 cmp w0,#1
 b.hi 1f
 ldr w1,[x28,#FACING]
 str w1,[x28,#STARTD]
 bl trim
 b Lexit
1:
 setv TOOL,0
 b Lexit
Lhome:
 setv PANX,0
 setv PANY,0
 setv ANGLE,0
 b LpanDone
Lpan:
 ldp w6,w7,[x28,#PANX]
 cmp w0,#123
 b.ne 1f
 add w6,w6,#24
1:
 cmp w0,#124
 b.ne 2f
 sub w6,w6,#24
2:
 cmp w0,#125
 b.ne 3f
 sub w7,w7,#12
3:
 cmp w0,#126
 b.ne 4f
 add w7,w7,#12
4:
 cmp w6,#0
 cneg w8,w6,lt
 cmp w8,#264
 b.hi Lexit
 cmp w7,#0
 cneg w8,w7,lt
 cmp w8,#156
 b.hi Lexit
 stp w6,w7,[x28,#PANX]
 b LpanDone
Lccw:
 mov w0,#3
 b Lturn
Lcw:
 mov w0,#1
Lturn:
 ldr w6,[x28,#ANGLE]
 add w6,w6,w0
 and w6,w6,#3
 str w6,[x28,#ANGLE]
LpanDone:
 setv ZOOM,0
 bl rebuild
 b Lexit
Lsoundscape:
 ldr w0,[x28,#AMBIENCE]
 eor w0,w0,#1
 str w0,[x28,#AMBIENCE]
 b Lexit
Lsignal:
 mov w0,w1
 bl change_signal
 b Lexit
Lzoom:
 ldr w0,[x28,#ZOOM]
 eor w0,w0,#1
 str w0,[x28,#ZOOM]
 b Lexit
Lmute:
 ldr w0,[x28,#MUTE]
 eor w0,w0,#1
 str w0,[x28,#MUTE]
 b Lexit
Ltoggle:
 ldr w0,[x28,#AIR]
 cbnz w0,Lrun
 ldr w0,[x28,#POS]
 cbz w0,Lrun
 ldr w0,[x28,#RUN]
 eor w0,w0,#1
 str w0,[x28,#RUN]
 b Lexit
Lrun:
 ldr w0,[x28,#COUNT]
 cmp w0,#3
 b.lo Lbad
 ldr w0,[x28,#AIR]
 cbz w0,1f
 ldr w0,[x28,#DIRTY]
 cbnz w0,1f
 ldr w0,[x28,#MODE]
 cmp w0,#2
 b.ne 1f
 mov w0,#0
 b Lpreset
1:
 bl empty_trains
 bl dispatch
 ldr w0,[x28,#SIGNAL]
 bl announce
 b Lexit
Lpreset:
 bl preset
 b Lexit
Lminus:
 ldr w0,[x28,#PRICE]
 cmp w0,#1
 b.le Lexit
 sub w0,w0,#1
 str w0,[x28,#PRICE]
 b Lexit
Lplus:
 ldr w0,[x28,#PRICE]
 cmp w0,#20
 b.ge Lexit
 add w0,w0,#1
 str w0,[x28,#PRICE]
 b Lexit
Lbad:
 setv NOTICE,100
 b Lexit
Lquit:
 setv ENDAPP,1
Lexit:
 restore
