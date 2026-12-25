resetPark:
 enter
 get w19,SMOKE
 get w20,MUTE
 get w21,NOBGM
 get w22,AUDIOOK
 get w23,FILLCOUNT
 mov x0,x28
 mov w1,#256
 bl _bzero
 put w19,SMOKE
 put w20,MUTE
 put w21,NOBGM
 put w22,AUDIOOK
 put w23,FILLCOUNT
 A x0,crowd
 mov w1,#14336
 bl _bzero
 set CX,480
 set CY,334
 set PRICE,6
 set HEIGHT,24
 set BOOM,-128
 leave

tick:
 get w8,PAUSED
 cbz w8,1f
 ret
1:
 enter
 get w19,TIME
 add w19,w19,#1
 put w19,TIME
 mov w8,#100
 mul w8,w19,w8
 mov w9,#OPENING
 udiv w8,w8,w9
 mov w9,#100
 cmp w8,w9
 csel w8,w8,w9,lo
 put w8,PROG
 cmp w19,#432
 b.ge 2f
 tst w19,#15
 b.ne 8f
 set FX,1
 b 8f
2:
 cmp w19,#1120
 b.ge 21f
 tst w19,#7
 b.ne 21f
 set FX,1
21:
 cmp w19,#OPENING
 b.ne 22f
 set FX,2
22:
 // Five individually gated clocks
 get w20,CLOSED
 add x21,x28,#PHASE
 mov w22,#0
 A x23,startAt
3:
 lsrv w8,w20,w22
 tbnz w8,#0,4f
 ldr w8,[x23,x22,lsl #2]
 cmp w19,w8
 b.lt 4f
 ldr w9,[x21,x22,lsl #2]
 add w9,w9,#1
 cmp w22,#3
 b.ne 31f
 add w9,w9,#2
31:
 str w9,[x21,x22,lsl #2]
4:
 add w22,w22,#1
 cmp w22,#5
 b.lt 3b
 // A latched winch, a dwell, an accelerated plunge and a short rebound.
 get w8,PHASE+4
 mov w9,#300
 udiv w10,w8,w9
 msub w8,w10,w9,w8
 cmp w8,#160
 b.ge 5f
 mov w9,#103
 mul w8,w8,w9
 mov w9,#160
 udiv w8,w8,w9
 add w8,w8,#24
 b 6f
5:
 subs w9,w8,#202
 mov w8,#127
 b.lt 6f
 cmp w9,#26
 b.ge 51f
 mul w9,w9,w9
 mov w10,#103
 mul w9,w9,w10
 mov w10,#676
 udiv w9,w9,w10
 sub w8,w8,w9
 b 6f
51:
 sub w9,w9,#26
 mov w8,#24
 cmp w9,#24
 b.ge 6f
 mov w10,#24
 sub w10,w10,w9
 mul w9,w10,w9
 add w8,w8,w9,lsr #4
6:
 put w8,HEIGHT
 cmp w19,#1120
 b.lt 8f
 tbnz w20,#4,7f
 get w8,TRACK
 A x9,rail
 lsr w10,w8,#8
 add x9,x9,x10,lsl #5
 ldr w9,[x9,#8]
 mov w11,#164
 sub w9,w11,w9
 lsl w9,w9,#1
 add w9,w9,#128
 cmp w10,#56
 mov w11,#122
 csel w9,w11,w9,lo
 put w9,SPD
 add w8,w8,w9
 cmp w8,#24,lsl #12
 sub w9,w8,#24,lsl #12
 csel w8,w8,w9,lo
 put w8,TRACK
 b 8f
7: put wzr,SPD
8:
 bl visitors
 get w8,SUN
 cbnz w8,82f
 // Day and night alternate after the first opening.
 subs w8,w19,#2256
 b.lt 82f
 mov w9,#3000
 udiv w10,w8,w9
 msub w8,w10,w9,w8
 mov w9,#1756
 sub w9,w9,w8
 cmp w8,w9
 csel w8,w8,w9,lt
 cmp w8,#0
 csel w8,w8,wzr,gt
 mov w9,#256
 cmp w8,w9
 csel w8,w8,w9,lt
 put w8,DARK
82:
 get w8,DARK
 cmp w8,#170
 b.lt 9f
 sub w8,w19,#12
 tst w8,#63
 b.ne 9f
 set FX,3
9:
 get w8,FOLLOW
 cbz w8,10f
 bl followCar
10: leave

.const
.p2align 2
startAt: .long 580,664,760,856,1120
.text
.p2align 2
demoCamera:
 set SHOW,1
 get w8,TIME
 mov w0,#480
 mov w1,#334
 mov w2,#0
 mov w3,#0
 mov w4,#0
 cmp w8,#1770
 b.lt 4f
 cmp w8,#1950
 b.ge 1f
 mov w2,#1
 sub w9,w8,#1770
 add w0,w0,w9,lsr #3
 sub w0,w0,#11
 b 4f
1:
 cmp w8,#2130
 b.ge 2f
 mov w3,#1
 mov w0,#201
 mov w1,#336
 mov w2,#2
 sub w9,w8,#1950
 add w0,w0,w9,lsr #3
 b 4f
2:
 cmp w8,#2310
 b.ge 3f
 mov w3,#1
 mov w0,#403
 mov w1,#271
 mov w2,#1
 sub w9,w8,#2130
 sub w0,w0,w9,lsr #2
 mov w4,#4
 b 4f
3:
 cmp w8,#2470
 b.lt 4f
 mov w9,#1
 put w9,HIDE
4:
 put w0,CX
 put w1,CY
 put w2,TURN
 put w3,ZOOM
 put w4,SEL
 ret

followCar:
 A x8,rail
 get w9,TRACK
 lsr w9,w9,#8
 add x8,x8,x9,lsl #5
 ldp w0,w1,[x8]
 ldr w2,[x8,#8]
 project w0,w1,w2
 get w8,CX
 get w9,CY
 sub w8,w8,w0
 sub w9,w9,w1
 add w8,w8,#480
 add w9,w9,#300
 put w8,CX
 put w9,CY
 b limitCam

render:
 enter
 bl ocean
 bl marine
 bl roads
 bl garden
 bl extras
 bl rides
 bl builder
 bl drawCrowd
 bl spectacle
 bl light
 get w8,ZOOM
 cbz w8,1f
 bl magnify
1:
 get w8,HIDE
 cbnz w8,2f
 bl panel
2: leave

// Center crop exactly doubled, even when the window backing store is Retina.
magnify:
 enter
 A x19,zoomcopy
 mov x0,x19
 mov x1,x27
 I w2,SIZE
 bl _memcpy
 I w8,576960
 add x19,x19,x8
 mov x20,x27
 mov w21,#300
1:
 add x22,x20,#3840
 mov w23,#120
2:
 ldr q0,[x19],#16
 zip1 v1.4s,v0.4s,v0.4s
 zip2 v2.4s,v0.4s,v0.4s
 stp q1,q2,[x20],#32
 stp q1,q2,[x22],#32
 subs w23,w23,#1
 b.ne 2b
 add x19,x19,#1920
 add x20,x20,#3840
 subs w21,w21,#1
 b.ne 1b
 leave

limitCam:
 get w0,CX
 get w1,CY
 mov w2,#60
 mov w3,#900
 cmp w0,w2
 csel w0,w2,w0,lt
 cmp w0,w3
 csel w0,w3,w0,gt
 mov w2,#56
 mov w3,#620
 cmp w1,w2
 csel w1,w2,w1,lt
 cmp w1,w3
 csel w1,w3,w1,gt
 put w0,CX
 put w1,CY
 ret
