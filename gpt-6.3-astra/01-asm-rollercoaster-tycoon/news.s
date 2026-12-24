.include "shared.s"
.const
months: .ascii "MAR\0APR\0MAY\0JUN\0JUL\0AUG\0SEP\0OCT\0"
yearWord: .asciz "YR"
redWord: .asciz "CLOSED"
yellowWord: .asciz "TEST"
greenWord: .asciz "OPEN"
bulletin: .asciz "PARK NEWS"
trains: .asciz "TRAINS"
trainOne: .asciz "1"
noTrain: .asciz "0"
trainTwo: .asciz "2"
n0: .asciz "RIDE CLOSED. GUESTS CAN STILL EXPLORE CEDAR BAY."
n1: .asciz "TEST RUN IN PROGRESS. NO PASSENGERS OR TICKET SALES."
n2: .asciz "PINE EXPRESS IS NOW OPEN! TWO TRAINS ARE IN SERVICE."
n3: .asciz "A TRAIN HAS DERAILED! PRESS R TO RESET THE RIDE."
n4: .asciz "GUEST 14 - THAT FIRST DROP LOOKS REALLY EXCITING!"
n5: .asciz "VISIT THE POP STAND BY THE GATE FOR A BALLOON."
n6: .asciz "HAPPY RIDERS HAVE RELEASED THEIR BALLOONS!"
n7: .asciz "GUEST 31 - I CAN SEE THE WHOLE PARK FROM THE WHEEL!"
n8: .asciz "FINISH THE CIRCUIT BEFORE OPENING THE RIDE."
n9: .asciz "CONSTRUCTION MODE. CLICK THE GOLD TIP TO ADD A SECTION."
n10: .asciz "THUNDER RUN IS NOW OPEN! WATCH THE HIGH SPEED LAKE CROSSING."
n11: .asciz "YOUR CUSTOM COASTER IS OPEN! THE FIRST GUESTS ARE BOARDING."
n12: .asciz "BREAKAWAY HAS CRASHED! PRESS R TO REOPEN PINE EXPRESS."
.p2align 2
headlines:
.long n0-headlines,n1-headlines,n2-headlines,n3-headlines,n4-headlines
.long n5-headlines,n6-headlines,n7-headlines,n8-headlines,n9-headlines
.long n10-headlines,n11-headlines,n12-headlines
.text
.p2align 2
.globl weather
weather:
 save
 view 392,20
 box -15,-16,86,33,0x122e40
 box -14,-15,84,30,0x326177
 box -13,-14,82,1,0x7ea6a9
 wire -11,-10,10,11,0xffed84
 wire -11,10,10,-11,0xffed84
 box -13,-1,27,3,0xffc247
 box -1,-13,3,27,0xffc247
 oval 0,0,10,10,0x926839
 oval 0,-1,9,9,0xff9d27
 oval -1,-2,7,7,0xffdc40
 box -5,-6,5,2,0xfff5b1
 box -6,-4,2,3,0xfff5b1
 ldr w6,[x28,#MONTH]
 adrL x2,months
 add x2,x2,x6,lsl #2
 at 19,-10
 color w3,0xffedb7
 mov w4,#1
 bl print
 num 43,-10,DAY,0xfffbe1
 label 19,3,yearWord,0xa8dddd
 num 43,3,YEAR,0xffffff
 restore

.macro lamp n,ink,shadow,txt
 box 0,0,60,36,0x142434
 box 1,1,57,33,0x70929b
 box 2,2,56,32,0x34596e
 oval 29,11,9,9,0x122838
 oval 29,11,7,7,\shadow
 cmp w21,#\n
 b.ne 1f
 box 1,1,58,1,0xffec94
 box 1,33,58,1,0xffda74
 box 1,1,1,33,0xffd36a
 box 58,1,1,33,0xffc65a
 oval 29,11,7,7,\ink
 box 26,7,4,2,0xfff2c3
1:
 .if \n==0
 label 12,23,\txt,0xf2f9ed
 .else
 label 18,23,\txt,0xf2f9ed
 .endif
 add w19,w19,#62
.endm
.globl signals
signals:
 save
 ldr w21,[x28,#SIGNAL]
 add w19,w19,#2
 add w20,w20,#105
 lamp 0,0xff4436,0x8b3732,redWord
 lamp 1,0xffc227,0x916832,yellowWord
 lamp 2,0x59ec52,0x2f7247,greenWord
 restore

.globl ticker
ticker:
 save
 view 0,492
 box 0,0,960,20,0x202738
 box 0,1,960,1,0xeff4d9
 box 0,2,960,17,0xf1d596
 box 0,3,960,2,0xdbab69
 ldr w6,[x28,#NEWS]
 ldr w7,[x28,#MODE]
 cmp w6,#2
 b.ne 2f
 ldr w8,[x28,#DIRTY]
 cbz w8,1f
 mov w6,#11
 b 3f
1:
 cbz w7,3f
 mov w6,#10
 b 3f
2:
 cmp w6,#3
 b.ne 3f
 cmp w7,#2
 b.ne 3f
 mov w6,#12
3:
 adrL x21,headlines
 ldrsw x7,[x21,x6,lsl #2]
 add x21,x21,x7
 ldr w6,[x28,#SCROLL]
 mov w22,#525
 sub w22,w22,w6
 mov w23,#2
4:
 mov w0,w22
 add w1,w20,#7
 mov x2,x21
 color w3,0x57352c
 mov w4,#1
 bl print
 add w22,w22,#745
 subs w23,w23,#1
 b.gt 4b
 box 0,2,112,17,0x214055
 box 2,3,108,15,0x267585
 box 7,6,12,9,0xffe6ab
 wire 7,6,13,11,0x88564a
 wire 19,6,13,11,0x88564a
 label 30,7,bulletin,0xffffd8
 box 860,2,100,17,0x244357
 box 861,3,98,15,0x277481
 label 877,7,trains,0xb9f9e5
 ldr w0,[x28,#SIGNAL]
 cbnz w0,7f
 label 931,7,noTrain,0xffb297
 b 6f
7:
 ldr w0,[x28,#SECOND]
 cbnz w0,5f
 label 931,7,trainOne,0xffea9c
 b 6f
5:
 label 931,7,trainTwo,0xffea9c
6: restore
